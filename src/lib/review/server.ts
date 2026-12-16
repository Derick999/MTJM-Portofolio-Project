import "server-only";
import { createHash, createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { publicText } from "@/lib/display";
import { PHOTO_BUCKET } from "@/lib/supabase";
import { isStage, STAGING_BUCKET, type ReviewPhoto, type ReviewProject, type ReviewStatus, type Visibility } from "./shared";

const serviceKey = () => process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";

/** Klien dengan service role. HANYA di server; null bila env belum diisi. */
export function serviceClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url || !serviceKey()) return null;
  return createClient(url, serviceKey(), { auth: { persistSession: false, autoRefreshToken: false } });
}

export interface TokenRow {
  id: string;
  label: string;
  token_hash: string;
  pin_hash: string | null;
  project_ids: string[] | null;
  auto_publish: boolean;
  expires_at: string;
  revoked_at: string | null;
}

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** Token acak 32 byte; yang disimpan hanya hash-nya. */
export function newToken() {
  const token = randomBytes(32).toString("base64url");
  return { token, hash: sha256(token) };
}

/** null = tidak dikenal, kedaluwarsa, atau dicabut. Hash dibandingkan dengan waktu konstan. */
export async function findToken(sb: SupabaseClient, token: string): Promise<TokenRow | null> {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  const { data, error } = await sb.from("review_tokens").select("*").is("revoked_at", null);
  if (error) throw new Error("Tabel review belum ada. Jalankan supabase/migrations/006_photo_review.sql.");
  const hash = sha256(token);
  let found: TokenRow | null = null;
  for (const row of data as TokenRow[]) if (same(row.token_hash, hash)) found = row;
  return found && new Date(found.expires_at).getTime() > Date.now() ? found : null;
}

export function hashPin(pin: string) {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${scryptSync(pin, salt, 32).toString("hex")}`;
}
export function checkPin(pin: string, stored: string) {
  const [salt, hash] = stored.split(":");
  return same(scryptSync(pin, salt, 32).toString("hex"), hash);
}

/** Cookie tanda PIN sudah benar. Berubah bila PIN atau token berbeda. */
export const pinCookieName = (t: TokenRow) => `review_${t.id}`;
export const pinCookieValue = (t: TokenRow) => createHmac("sha256", serviceKey()).update(`${t.id}:${t.pin_hash}`).digest("hex");
export const isUnlocked = (t: TokenRow, cookie: string | undefined) => !t.pin_hash || same(cookie ?? "", pinCookieValue(t));

export const inScope = (t: TokenRow, projectId: string) => !t.project_ids || t.project_ids.includes(projectId);

/** Permintaan dari admin yang sedang login (memakai auth admin yang sudah ada). */
export async function isAdminRequest(sb: SupabaseClient, request: Request): Promise<boolean> {
  const jwt = request.headers.get("authorization")?.replace(/^Bearer /, "");
  if (!jwt) return false;
  const { data } = await sb.auth.getUser(jwt);
  if (!data.user) return false;
  const { data: admin } = await sb.from("admins").select("user_id").eq("user_id", data.user.id).maybeSingle();
  return Boolean(admin);
}

export const publicUrl = (sb: SupabaseClient, path: string) => sb.storage.from(PHOTO_BUCKET).getPublicUrl(path).data.publicUrl;

export interface PhotoDbRow {
  id: string;
  project_id: string;
  url: string;
  sort_order: number;
  stage: string;
  review_status: ReviewStatus;
  source: "admin" | "owner";
  review_note: string | null;
  thumb_path: string | null;
  staging_path: string | null;
  admin_locked: boolean;
  owner_reviewed_at: string | null;
  reviewed_at: string | null;
}

/** staging_path menyimpan file penuh; thumbnail selalu "<id>_thumb.webp" di sebelahnya. */
export const thumbOf = (path: string) => path.replace(/\.webp$/, "_thumb.webp");

export async function toReviewPhotos(sb: SupabaseClient, rows: PhotoDbRow[]): Promise<ReviewPhoto[]> {
  const staged = rows.flatMap((r) => (r.staging_path ? [r.staging_path, thumbOf(r.staging_path)] : []));
  const signed = new Map<string, string>();
  if (staged.length) {
    const { data } = await sb.storage.from(STAGING_BUCKET).createSignedUrls(staged, 3600);
    for (const s of data ?? []) if (s.path && s.signedUrl) signed.set(s.path, s.signedUrl);
  }
  return [...rows]
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((r) => {
      const url = r.staging_path ? (signed.get(r.staging_path) ?? "") : r.url;
      const thumb = r.staging_path ? signed.get(thumbOf(r.staging_path)) : r.thumb_path ? publicUrl(sb, r.thumb_path) : "";
      return {
        id: r.id,
        url,
        thumb: thumb || url,
        stage: isStage(r.stage) ? r.stage : "progress",
        status: r.review_status,
        source: r.source,
        note: r.review_note ?? "",
        staged: Boolean(r.staging_path),
        locked: r.admin_locked,
        reviewed: Boolean(r.owner_reviewed_at),
      };
    });
}

interface ProjectDbRow {
  id: string;
  name: string;
  city: string;
  province: string;
  year: number;
  description: string;
  status_data: string;
  owner_visibility: Visibility;
  owner_reviewed_at: string | null;
  project_photos: PhotoDbRow[];
}

/** Proyek dalam cakupan token (atau satu proyek saja). Tidak menyertakan catatan internal. */
export async function loadReviewProjects(sb: SupabaseClient, t: TokenRow, only?: string): Promise<ReviewProject[]> {
  let query = sb
    .from("projects")
    .select("id,name,city,province,year,description,status_data,owner_visibility,owner_reviewed_at,project_photos(*)")
    .order("year", { ascending: false })
    .order("name");
  if (only) query = query.eq("id", only);
  else if (t.project_ids) query = query.in("id", t.project_ids);
  const { data, error } = await query;
  if (error) throw new Error("Data proyek gagal dimuat.");
  const rows = data as unknown as ProjectDbRow[];
  // satu panggilan signed URL untuk semua foto staging
  const photos = await toReviewPhotos(sb, rows.flatMap((p) => p.project_photos));
  const byId = new Map(photos.map((p) => [p.id, p]));
  return rows.map((p) => {
    const own = [...p.project_photos].sort((a, b) => a.sort_order - b.sort_order).map((r) => byId.get(r.id)!);
    return {
      id: p.id,
      name: p.name,
      city: p.city,
      province: p.province,
      year: p.year,
      description: publicText(p.description),
      draft: p.status_data !== "published",
      visibility: p.owner_visibility,
      // direview = pemilik sudah memilih tampil/sembunyi, dan semua foto yang bisa diputuskan sudah diputuskan
      reviewed: Boolean(p.owner_reviewed_at) && (p.owner_visibility === "hidden" || own.every((f) => f.staged || f.locked || f.reviewed)),
      photos: own,
    };
  });
}

export async function writeLog(
  sb: SupabaseClient,
  entry: { decision: string; token_id?: string | null; project_id?: string; photo_id?: string; note?: string },
) {
  const { error } = await sb.from("photo_review_log").insert(entry);
  if (error) console.error("photo_review_log:", error.message);
}
