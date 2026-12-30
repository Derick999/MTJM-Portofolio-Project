// Dipakai server dan browser. Tidak boleh berisi rahasia.

export type ReviewStatus = "pending" | "approved" | "rejected";
export type Visibility = "visible" | "hidden" | "undecided";

export const STAGING_BUCKET = "photo-staging";
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
export const MAX_FILES_PER_UPLOAD = 10;
export const UPLOAD_TYPES = ["image/jpeg", "image/png", "image/webp"];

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
  reviewed: boolean;
}

export interface ReviewProject {
  id: string;
  name: string;
  city: string;
  province: string;
  year: number;
  description: string;
  draft: boolean;
  visibility: Visibility;
  reviewed: boolean;
  photos: ReviewPhoto[];
}
