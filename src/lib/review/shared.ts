// Dipakai server dan browser. Tidak boleh berisi rahasia.

export type ReviewStatus = "pending" | "approved" | "rejected";
export type Visibility = "visible" | "hidden" | "undecided";

export const STAGING_BUCKET = "photo-staging";
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
export const MAX_FILES_PER_UPLOAD = 10;
export const UPLOAD_TYPES = ["image/jpeg", "image/png", "image/webp"];

export const NOTE_MAX = 1000;
/**
 * Catatan pemilik per proyek disimpan sebagai satu baris di photo_review_log (tertutup untuk publik, tanpa migrasi baru);
 * jenis barisnya menandai sudah ditangani admin atau belum.
 */
export const NOTE_OPEN = "project_note";
export const NOTE_DONE = "project_note_done";

/**
 * Status "sudah dicek" juga dicatat di photo_review_log. projects.owner_reviewed_at tidak dipakai: kolom itu terisi saat pemilik
 * memilih Tampilkan/Sembunyikan, padahal tanda dicek hanya boleh dari tombolnya sendiri.
 */
export const CHECKED = "project_checked";
export const UNCHECKED = "project_unchecked";
export type CheckState = "unchecked" | "checked" | "recheck";
export const CHECK_LABEL: Record<CheckState, string> = { unchecked: "Belum dicek", checked: "Sudah dicek", recheck: "Perlu dicek ulang" };

export type Completeness = "none" | "has";
export const COMPLETENESS_LABEL: Record<Completeness, string> = { none: "Belum ada foto", has: "Sudah ada foto" };
/** Dihitung dari foto yang sudah disetujui. */
export const completeness = (photos: { status: ReviewStatus }[]): Completeness => (photos.some((p) => p.status === "approved") ? "has" : "none");

export interface ReviewPhoto {
  id: string;
  url: string;
  thumb: string;
  status: ReviewStatus;
  source: "admin" | "owner";
  note: string;
  /** Unggahan yang belum terbit (masih di bucket staging). */
  staged: boolean;
  locked: boolean;
}

export interface ReviewProject {
  id: string;
  name: string;
  city: string;
  province: string;
  year: number;
  owner: string;
  customer: string;
  client: string;
  services: string[];
  description: string;
  draft: boolean;
  visibility: Visibility;
  check: CheckState;
  checkedAt: string | null;
  /** Waktu data ini dibaca: foto yang masuk sesudahnya belum dilihat pemilik. */
  loadedAt: string;
  note: string;
  photos: ReviewPhoto[];
}
