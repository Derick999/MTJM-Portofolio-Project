import "server-only";
import { createHash, createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { legacyToServices } from "@/config/services";
import { publicText } from "@/lib/display";
import { PHOTO_BUCKET } from "@/lib/supabase";
import { CHECKED, NOTE_DONE, NOTE_OPEN, STAGING_BUCKET, UNCHECKED, type CheckState, type ReviewPhoto, type ReviewProject, type ReviewStatus, type Visibility } from "./shared";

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
  review_status: ReviewStatus;
  source: "admin" | "owner";
  review_note: string | null;
  thumb_path: string | null;
  staging_path: string | null;
  admin_locked: boolean;
  reviewed_at: string | null;
  created_at: string | null;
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
        status: r.review_status,
        source: r.source,
        note: r.review_note ?? "",
        staged: Boolean(r.staging_path),
        locked: r.admin_locked,
      };
    });
}

interface ProjectDbRow {
  id: string;
  name: string;
  city: string;
  province: string;
  year: number;
  owner: string | null;
  customer: string | null;
  client: string | null;
  category: string;
  services: string[] | null;
  description: string;
  status_data: string;
  owner_visibility: Visibility;
  project_photos: PhotoDbRow[];
}

export interface LogRow {
  id: string;
  project_id: string;
  token_id: string | null;
  decision: string;
  note: string | null;
  created_at: string;
}

/** Baris log jenis tertentu, terbaru dulu. Diambil per halaman karena satu permintaan dibatasi 1000 baris. */
export async function readLog(sb: SupabaseClient, decisions: string[], projectId?: string): Promise<LogRow[]> {
  const all: LogRow[] = [];
  for (let from = 0; ; from += 1000) {
    let query = sb.from("photo_review_log").select("id,project_id,token_id,decision,note,created_at").in("decision", decisions)
      .order("created_at", { ascending: false }).order("id").range(from, from + 999);
    if (projectId) query = query.eq("project_id", projectId);
    const { data, error } = await query;
    if (error) throw new Error("Log review gagal dimuat.");
    all.push(...(data as LogRow[]));
    if (data.length < 1000) return all;
  }
}

/** "admin_approve" = foto diterbitkan atau ditampilkan lagi oleh admin. */
export const CHECK_DECISIONS = [CHECKED, UNCHECKED, "admin_approve"];

/** `log` = baris satu proyek, terbaru dulu. */
export function checkState(log: LogRow[], photos: { created_at: string | null }[]): { state: CheckState; at: string | null } {
  const last = log.find((l) => l.decision === CHECKED || l.decision === UNCHECKED);
  if (last?.decision !== CHECKED) return { state: "unchecked", at: null };
  // `note` menyimpan waktu data yang dilihat pemilik saat menekan tombol
  const seen = Math.min(Date.parse(last.note ?? "") || Infinity, Date.parse(last.created_at));
  const changed =
    photos.some((p) => p.created_at && Date.parse(p.created_at) > seen) ||
    log.some((l) => l.decision === "admin_approve" && Date.parse(l.created_at) > seen);
  return { state: changed ? "recheck" : "checked", at: last.created_at };
}

/** Proyek dalam cakupan token (atau satu proyek saja). Tidak menyertakan catatan internal. */
export async function loadReviewProjects(sb: SupabaseClient, t: TokenRow, only?: string): Promise<ReviewProject[]> {
  let query = sb
    .from("projects")
    .select("*, project_photos(*)") // hanya kolom yang dipetakan di bawah yang sampai ke browser
    .order("year", { ascending: false })
    .order("name");
  if (only) query = query.eq("id", only);
  const { data, error } = await query;
  if (error) throw new Error("Data proyek gagal dimuat.");
  // cakupan disaring di sini, bukan lewat URL: ratusan id membuat alamat permintaan terlalu panjang
  const rows = (data as unknown as ProjectDbRow[]).filter((p) => inScope(t, p.id));
  // satu panggilan signed URL untuk semua foto staging
  const photos = await toReviewPhotos(sb, rows.flatMap((p) => p.project_photos));
  const byId = new Map(photos.map((p) => [p.id, p]));
  const loadedAt = new Date().toISOString();
  const log = await readLog(sb, [NOTE_OPEN, NOTE_DONE, ...CHECK_DECISIONS], only);
  return rows.map((p) => {
    const own = [...p.project_photos].sort((a, b) => a.sort_order - b.sort_order).map((r) => byId.get(r.id)!);
    const mine = log.filter((l) => l.project_id === p.id);
    const { state, at } = checkState(mine, p.project_photos);
    return {
      id: p.id,
      name: p.name,
      city: p.city,
      province: p.province,
      year: p.year,
      owner: p.owner ?? "",
      customer: p.customer ?? "",
      client: p.client ?? "",
      services: p.services?.length ? p.services : legacyToServices(p.category, p.name),
      description: publicText(p.description),
      draft: p.status_data !== "published",
      visibility: p.owner_visibility,
      check: state,
      checkedAt: at,
      loadedAt,
      note: mine.find((l) => l.decision === NOTE_OPEN || l.decision === NOTE_DONE)?.note ?? "",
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
