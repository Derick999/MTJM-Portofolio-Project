// Semua perubahan dari halaman pemilik lewat sini (service role hanya di server). Tidak ada aksi hapus untuk pemilik.
import { randomUUID } from "node:crypto";
import { revalidateTag } from "next/cache";
import { NextResponse, type NextRequest } from "next/server";
import { PHOTO_BUCKET } from "@/lib/supabase";
import { processPhoto } from "@/lib/review/image";
import { CHECKED, MAX_UPLOAD_BYTES, NOTE_DONE, NOTE_MAX, NOTE_OPEN, STAGING_BUCKET, UNCHECKED, UPLOAD_TYPES } from "@/lib/review/shared";
import {
  checkPin, findToken, inScope, isUnlocked, loadReviewProjects, pinCookieName, pinCookieValue, publicUrl, serviceClient, thumbOf, writeLog,
} from "@/lib/review/server";

export const maxDuration = 60; // pemrosesan satu foto per permintaan

const UPLOADS_PER_HOUR = 60;
const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });
// beranda, pencarian, dan sitemap memakai cache 60 detik: buang segera supaya perubahan langsung terlihat
const refreshPublic = () => revalidateTag("projects", { expire: 0 });

export async function POST(request: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const sb = serviceClient();
  if (!sb) return fail("Fitur review belum dikonfigurasi di server.", 503);
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return fail("Permintaan tidak sah.");
  const token = await findToken(sb, (await params).token);
  if (!token) return fail("Tautan tidak berlaku lagi.", 404);
  const text = (key: string) => (typeof body[key] === "string" ? (body[key] as string) : "");

  if (body.action === "pin") {
    if (!token.pin_hash) return NextResponse.json({ ok: true });
    const { data: allowed, error } = await sb.rpc("review_pin_try", { p_token: token.id });
    if (error) return fail("PIN tidak bisa diperiksa.", 500);
    if (!allowed) return fail("Terlalu banyak percobaan. Coba lagi dalam 15 menit.", 429);
    if (!checkPin(text("pin"), token.pin_hash)) return fail("PIN salah.", 401);
    await sb.from("review_tokens").update({ pin_attempts: 0, pin_window_start: null }).eq("id", token.id);
    const res = NextResponse.json({ ok: true });
    res.cookies.set(pinCookieName(token), pinCookieValue(token), {
      httpOnly: true, sameSite: "strict", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 12,
    });
    return res;
  }

  if (!isUnlocked(token, request.cookies.get(pinCookieName(token))?.value)) return fail("Masukkan PIN terlebih dahulu.", 401);
  const updated = async (projectId: string, extra: object = {}) =>
    NextResponse.json({ project: (await loadReviewProjects(sb, token, projectId))[0], ...extra });
  const now = new Date().toISOString();

  if (body.action === "visibility") {
    const projectId = text("projectId");
    const value = text("value");
    if (!inScope(token, projectId)) return fail("Proyek di luar cakupan tautan.", 403);
    if (value !== "visible" && value !== "hidden") return fail("Pilihan tidak sah.");
    const { error } = await sb.from("projects").update({ owner_visibility: value, owner_reviewed_at: now }).eq("id", projectId);
    if (error) return fail("Perubahan gagal disimpan.", 500);
    await writeLog(sb, { token_id: token.id, project_id: projectId, decision: value === "visible" ? "show" : "hide" });
    refreshPublic();
    return updated(projectId);
  }

  // "Hapus dari web" / "Tampilkan lagi": hanya mengubah status, file dan barisnya tetap ada
  if (body.action === "photo") {
    const value = text("value");
    if (value !== "hide" && value !== "show") return fail("Pilihan tidak sah.");
    const { data: photo } = await sb.from("project_photos").select("id,project_id,staging_path,admin_locked").eq("id", text("photoId")).maybeSingle();
    if (!photo || !inScope(token, photo.project_id)) return fail("Foto tidak ditemukan.", 404);
    // unggahan yang belum terbit diputuskan admin (kalau tidak, moderasi bisa dilewati)
    if (photo.staging_path || photo.admin_locked) return fail("Foto ini hanya bisa diputuskan oleh admin.", 403);
    const { error } = await sb
      .from("project_photos")
      .update({ review_status: value === "show" ? "approved" : "rejected", reviewed_at: now, owner_reviewed_at: now })
      .eq("id", photo.id);
    if (error) return fail("Perubahan gagal disimpan.", 500);
    const decision = value === "show" ? "restore_photo" : "hide_photo";
    await writeLog(sb, { token_id: token.id, project_id: photo.project_id, photo_id: photo.id, decision });
    refreshPublic();
    return updated(photo.project_id);
  }

  // Catatan pemilik per proyek; tidak mengubah data proyek.
  if (body.action === "note") {
    const projectId = text("projectId");
    const note = text("note");
    if (!inScope(token, projectId)) return fail("Proyek di luar cakupan tautan.", 403);
    if (note.length > NOTE_MAX) return fail(`Catatan maksimal ${NOTE_MAX} karakter.`);
    const { data: exists } = await sb.from("projects").select("id").eq("id", projectId).maybeSingle();
    if (!exists) return fail("Proyek tidak ditemukan.", 404);
    const { data: rows, error: readError } = await sb.from("photo_review_log").select("id,note")
      .eq("project_id", projectId).in("decision", [NOTE_OPEN, NOTE_DONE]).order("created_at", { ascending: false }).limit(1);
    if (readError) return fail("Catatan gagal disimpan.", 500);
    const old = rows?.[0];
    // teks sama (mis. kirim ulang) dibiarkan, supaya catatan yang sudah ditangani tidak muncul lagi
    if ((old?.note ?? "") !== note) {
      const row = { token_id: token.id, project_id: projectId, decision: NOTE_OPEN, note, created_at: now };
      const { error } = old
        ? await sb.from("photo_review_log").update(row).eq("id", old.id)
        : await sb.from("photo_review_log").insert(row);
      if (error) return fail("Catatan gagal disimpan.", 500);
    }
    return NextResponse.json({ ok: true });
  }

  // Tanda "sudah dicek" HANYA dari tombolnya sendiri, tidak pernah otomatis.
  if (body.action === "check") {
    const projectId = text("projectId");
    if (!inScope(token, projectId)) return fail("Proyek di luar cakupan tautan.", 403);
    if (typeof body.value !== "boolean") return fail("Pilihan tidak sah.");
    const { data: exists } = await sb.from("projects").select("id").eq("id", projectId).maybeSingle();
    if (!exists) return fail("Proyek tidak ditemukan.", 404);
    const { error } = await sb.from("photo_review_log").insert({
      token_id: token.id, project_id: projectId, decision: body.value ? CHECKED : UNCHECKED, note: text("seenAt") || null,
    });
    if (error) return fail("Status gagal disimpan.", 500);
    return updated(projectId);
  }

  if (body.action === "upload-url") {
    const projectId = text("projectId");
    if (!inScope(token, projectId)) return fail("Proyek di luar cakupan tautan.", 403);
    if (!UPLOAD_TYPES.includes(text("type"))) return fail("Hanya file JPG, PNG, atau WebP.");
    if (!(Number(body.size) > 0 && Number(body.size) <= MAX_UPLOAD_BYTES)) return fail("Ukuran file maksimal 10 MB.");
    const { data: exists } = await sb.from("projects").select("id").eq("id", projectId).maybeSingle();
    if (!exists) return fail("Proyek tidak ditemukan.", 404);
    const { data: logId, error } = await sb.rpc("review_reserve_upload", { p_token: token.id, p_project: projectId, p_max: UPLOADS_PER_HOUR });
    if (error) return fail("Unggahan tidak bisa dimulai.", 500);
    if (!logId) return fail(`Batas ${UPLOADS_PER_HOUR} unggahan per jam tercapai. Coba lagi nanti.`, 429);
    const path = `incoming/${token.id}/${randomUUID()}`;
    const signed = await sb.storage.from(STAGING_BUCKET).createSignedUploadUrl(path);
    if (signed.error) return fail("Unggahan tidak bisa dimulai.", 500);
    return NextResponse.json({ path, signature: signed.data.token });
  }

  if (body.action === "finalize") {
    const projectId = text("projectId");
    const path = text("path");
    const match = path.match(/^incoming\/([0-9a-f-]{36})\/([0-9a-f-]{36})$/);
    if (!inScope(token, projectId) || match?.[1] !== token.id) return fail("Permintaan tidak sah.", 403);
    const id = match[2]; // id foto = id file unggahan, jadi tidak bisa diproses dua kali
    const staging = sb.storage.from(STAGING_BUCKET);
    const raw = await staging.download(path);
    if (raw.error) return fail("File unggahan tidak ditemukan.");
    try {
      const out = raw.data.size <= MAX_UPLOAD_BYTES ? await processPhoto(Buffer.from(await raw.data.arrayBuffer())) : null;
      if (!out) return fail("File bukan foto JPG/PNG/WebP yang sah, atau terlalu besar.");

      const auto = token.auto_publish;
      const full = auto ? `${projectId}/${id}.webp` : `pending/${id}.webp`;
      const target = sb.storage.from(auto ? PHOTO_BUCKET : STAGING_BUCKET);
      const options = { contentType: "image/webp", cacheControl: "31536000" };
      const up = [await target.upload(full, out.full, options), await target.upload(thumbOf(full), out.thumb, options)];
      if (up.some((u) => u.error)) {
        await target.remove([full, thumbOf(full)]);
        return fail("Foto gagal disimpan. Coba lagi.", 500);
      }
      const { data: last } = await sb.from("project_photos").select("sort_order").eq("project_id", projectId).order("sort_order", { ascending: false }).limit(1);
      const { error } = await sb.from("project_photos").insert({
        id,
        project_id: projectId,
        url: auto ? publicUrl(sb, full) : "",
        thumb_path: auto ? thumbOf(full) : null,
        staging_path: auto ? null : full,
        sort_order: (last?.[0]?.sort_order ?? -1) + 1,
        source: "owner",
        review_status: auto ? "approved" : "pending",
        reviewed_at: auto ? now : null,
        owner_reviewed_at: auto ? now : null,
      });
      if (error) {
        await target.remove([full, thumbOf(full)]);
        return fail("Foto gagal disimpan. Coba lagi.", 500);
      }
      await writeLog(sb, { token_id: token.id, project_id: projectId, photo_id: id, decision: auto ? "auto_publish" : "submitted" });
      if (auto) refreshPublic();
      return updated(projectId);
    } finally {
      await staging.remove([path]); // foto asli tidak disimpan
    }
  }

  return fail("Aksi tidak dikenal.");
}
