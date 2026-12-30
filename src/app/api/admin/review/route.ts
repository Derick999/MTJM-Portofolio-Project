// Kelola tautan review dan moderasi foto. Hanya admin yang sedang login.
import { NextResponse } from "next/server";
import { PHOTO_BUCKET } from "@/lib/supabase";
import { NOTE_DONE, NOTE_OPEN, STAGING_BUCKET } from "@/lib/review/shared";
import {
  CHECK_DECISIONS, checkState, hashPin, isAdminRequest, newToken, publicUrl, readLog, serviceClient, thumbOf, toReviewPhotos, writeLog, type PhotoDbRow,
} from "@/lib/review/server";
import type { SupabaseClient } from "@supabase/supabase-js";

export const maxDuration = 60;

const KEEP_REJECTED_DAYS = 30;
const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

/** Dijalankan saat halaman moderasi dibuka (tanpa cron): buang unggahan ditolak > 30 hari, file asli yang tertinggal, dan file yatim. */
async function cleanup(sb: SupabaseClient) {
  const staging = sb.storage.from(STAGING_BUCKET);
  const limit = new Date(Date.now() - KEEP_REJECTED_DAYS * 86_400_000).toISOString();
  const { data: old } = await sb.from("project_photos").select("id,staging_path").eq("review_status", "rejected").not("staging_path", "is", null).lt("reviewed_at", limit);
  for (const row of old ?? []) {
    await staging.remove([row.staging_path, thumbOf(row.staging_path)]);
    await sb.from("project_photos").delete().eq("id", row.id);
  }
  const stale = (createdAt: string | null) => Boolean(createdAt) && Date.now() - Date.parse(createdAt!) > 3 * 3_600_000;
  const { data: folders } = await staging.list("incoming");
  for (const folder of folders ?? []) {
    const { data: files } = await staging.list(`incoming/${folder.name}`);
    const gone = (files ?? []).filter((f) => stale(f.created_at)).map((f) => `incoming/${folder.name}/${f.name}`);
    if (gone.length) await staging.remove(gone);
  }
  // file pending yang barisnya sudah hilang (mis. proyeknya dihapus)
  const { data: files } = await staging.list("pending", { limit: 1000 });
  const { data: rows, error } = await sb.from("project_photos").select("staging_path").not("staging_path", "is", null);
  if (error) return;
  const known = new Set((rows ?? []).flatMap((r) => [r.staging_path, thumbOf(r.staging_path)]));
  const orphans = (files ?? []).filter((f) => stale(f.created_at) && !known.has(`pending/${f.name}`)).map((f) => `pending/${f.name}`);
  if (orphans.length) await staging.remove(orphans);
}

/** Catatan pemilik dan status "sudah dicek" per proyek. Tersimpan di log, jadi tetap ada walau tautannya sudah tidak berlaku. */
async function projectReviews(sb: SupabaseClient) {
  const log = await readLog(sb, [NOTE_OPEN, NOTE_DONE, ...CHECK_DECISIONS]);
  const projects = await sb.from("projects").select("id,name,year,project_photos(created_at)").order("year", { ascending: false }).order("name");
  if (projects.error) throw new Error("Data proyek gagal dimuat.");
  const rows = projects.data as { id: string; name: string; year: number; project_photos: { created_at: string | null }[] }[];
  const names = new Map(rows.map((p) => [p.id, `${p.name} (${p.year})`]));
  const byProject = new Map<string, typeof log>();
  for (const l of log) byProject.set(l.project_id, [...(byProject.get(l.project_id) ?? []), l]);
  return {
    notes: log
      .filter((n) => (n.decision === NOTE_OPEN || n.decision === NOTE_DONE) && names.has(n.project_id) && n.note?.trim())
      .map((n) => ({
        id: n.id,
        projectId: n.project_id,
        project: names.get(n.project_id)!,
        tokenId: n.token_id,
        note: n.note!,
        at: n.created_at,
        done: n.decision === NOTE_DONE,
      })),
    checks: rows.map((p) => ({ projectId: p.id, project: names.get(p.id)!, ...checkState(byProject.get(p.id) ?? [], p.project_photos) })),
  };
}

async function overview(sb: SupabaseClient) {
  const tokens = await sb.from("review_tokens").select("id,label,pin_hash,project_ids,auto_publish,expires_at,revoked_at,created_at").order("created_at", { ascending: false });
  if (tokens.error) throw new Error("Tabel review belum ada. Jalankan supabase/migrations/006_photo_review.sql.");
  const photos = await sb.from("project_photos").select("*, projects(name,year)").eq("source", "owner").order("created_at", { ascending: false });
  if (photos.error) throw new Error("Foto gagal dimuat.");
  const rows = photos.data as unknown as (PhotoDbRow & { projects: { name: string; year: number } | null })[];
  const views = new Map((await toReviewPhotos(sb, rows)).map((p) => [p.id, p]));
  return {
    ...(await projectReviews(sb)),
    tokens: tokens.data.map(({ pin_hash, ...t }) => ({
      ...t,
      has_pin: Boolean(pin_hash),
      state: t.revoked_at ? "Dicabut" : Date.parse(t.expires_at) < Date.now() ? "Kedaluwarsa" : "Aktif",
    })),
    photos: rows.map((r) => ({ ...views.get(r.id)!, project: r.projects ? `${r.projects.name} (${r.projects.year})` : "-" })),
  };
}

export async function POST(request: Request) {
  const sb = serviceClient();
  if (!sb) return fail("Fitur review belum dikonfigurasi: isi SUPABASE_SERVICE_ROLE_KEY di server.", 503);
  if (!(await isAdminRequest(sb, request))) return fail("Hanya admin.", 401);
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return fail("Permintaan tidak sah.");
  try {
    if (body.action === "list") {
      await cleanup(sb).catch((e) => console.error("cleanup:", e));
      return NextResponse.json(await overview(sb));
    }

    if (body.action === "create") {
      const label = String(body.label ?? "").trim().slice(0, 100);
      const days = Number(body.days);
      const pin = String(body.pin ?? "").trim();
      const ids = Array.isArray(body.projectIds) ? body.projectIds.filter((x): x is string => typeof x === "string") : [];
      if (!label) return fail("Label wajib diisi.");
      if (!(days >= 1 && days <= 365)) return fail("Masa berlaku 1 sampai 365 hari.");
      if (pin && !/^\d{4,12}$/.test(pin)) return fail("PIN harus 4 sampai 12 angka.");
      const { token, hash } = newToken();
      const { error } = await sb.from("review_tokens").insert({
        label,
        token_hash: hash,
        pin_hash: pin ? hashPin(pin) : null,
        project_ids: ids.length ? ids : null,
        auto_publish: body.autoPublish === true,
        expires_at: new Date(Date.now() + days * 86_400_000).toISOString(),
      });
      if (error) return fail("Tautan gagal dibuat.", 500);
      return NextResponse.json({ path: `/review/${token}`, ...(await overview(sb)) }); // token hanya dikirim sekali
    }

    if (body.action === "revoke") {
      const { error } = await sb.from("review_tokens").update({ revoked_at: new Date().toISOString() }).eq("id", String(body.id));
      if (error) return fail("Tautan gagal dicabut.", 500);
      return NextResponse.json(await overview(sb));
    }

    if (body.action === "note-done") {
      // `at` = versi yang dilihat admin: bila pemilik sudah mengubahnya, biarkan tetap belum ditangani
      const { error } = await sb.from("photo_review_log").update({ decision: NOTE_DONE })
        .eq("id", String(body.id)).eq("created_at", String(body.at)).eq("decision", NOTE_OPEN);
      if (error) return fail("Catatan gagal ditandai.", 500);
      return NextResponse.json(await overview(sb));
    }

    if (body.action === "approve" || body.action === "reject" || body.action === "delete") {
      const { data } = await sb.from("project_photos").select("*").eq("id", String(body.id)).maybeSingle();
      const photo = data as PhotoDbRow | null;
      if (!photo) return fail("Foto tidak ditemukan.", 404);
      const staging = sb.storage.from(STAGING_BUCKET);
      const now = new Date().toISOString();

      if (body.action === "approve") {
        const change: Record<string, unknown> = { review_status: "approved", reviewed_at: now, admin_locked: false };
        if (photo.staging_path) {
          const full = `${photo.project_id}/${photo.id}.webp`;
          for (const [from, to] of [[photo.staging_path, full], [thumbOf(photo.staging_path), thumbOf(full)]]) {
            const file = await staging.download(from);
            if (file.error) return fail("File di staging tidak ditemukan.", 500);
            const up = await sb.storage.from(PHOTO_BUCKET).upload(to, Buffer.from(await file.data.arrayBuffer()), { contentType: "image/webp", cacheControl: "31536000", upsert: true });
            if (up.error) return fail("Foto gagal diterbitkan.", 500);
          }
          Object.assign(change, { url: publicUrl(sb, full), thumb_path: thumbOf(full), staging_path: null });
        }
        const { error } = await sb.from("project_photos").update(change).eq("id", photo.id);
        if (error) return fail("Foto gagal disetujui.", 500);
        if (photo.staging_path) await staging.remove([photo.staging_path, thumbOf(photo.staging_path)]);
      } else if (body.action === "reject") {
        const { error } = await sb.from("project_photos").update({ review_status: "rejected", reviewed_at: now, admin_locked: true }).eq("id", photo.id);
        if (error) return fail("Foto gagal ditolak.", 500);
      } else {
        if (photo.source !== "owner") return fail("Hanya unggahan pemilik yang bisa dihapus di sini.", 403);
        const { error } = await sb.from("project_photos").delete().eq("id", photo.id);
        if (error) return fail("Foto gagal dihapus.", 500);
        if (photo.staging_path) await staging.remove([photo.staging_path, thumbOf(photo.staging_path)]);
        else await sb.storage.from(PHOTO_BUCKET).remove([`${photo.project_id}/${photo.id}.webp`, `${photo.project_id}/${photo.id}_thumb.webp`]);
      }
      await writeLog(sb, { project_id: photo.project_id, photo_id: photo.id, decision: `admin_${body.action}` });
      return NextResponse.json(await overview(sb));
    }
    return fail("Aksi tidak dikenal.");
  } catch (e) {
    return fail(e instanceof Error ? e.message : "Gagal.", 500);
  }
}
