// Dipakai server dan browser. Tidak boleh berisi rahasia.

export type Stage = "progress" | "final" | "detail";
export type ReviewStatus = "pending" | "approved" | "rejected";
export type Visibility = "visible" | "hidden" | "undecided";

export const STAGES: { id: Stage; label: string }[] = [
  { id: "progress", label: "Dokumentasi pekerjaan" },
  { id: "final", label: "Hasil akhir" },
  { id: "detail", label: "Detail/peralatan" },
];
export const isStage = (v: unknown): v is Stage => v === "progress" || v === "final" || v === "detail";
export const stageLabel = (s: Stage) => STAGES.find((x) => x.id === s)!.label;

export const STAGING_BUCKET = "photo-staging";
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
export const MAX_FILES_PER_UPLOAD = 10;
export const UPLOAD_TYPES = ["image/jpeg", "image/png", "image/webp"];

export type Completeness = "none" | "progress-only" | "complete";
export const COMPLETENESS_LABEL: Record<Completeness, string> = {
  none: "Belum ada foto",
  "progress-only": "Hanya dokumentasi pekerjaan",
  complete: "Lengkap",
};
/** Dihitung dari foto yang sudah disetujui. Lengkap = minimal satu foto hasil akhir. */
export function completeness(photos: { stage: Stage; status: ReviewStatus }[]): Completeness {
  const approved = photos.filter((p) => p.status === "approved");
  if (!approved.length) return "none";
  return approved.some((p) => p.stage === "final") ? "complete" : "progress-only";
}

export interface ReviewPhoto {
  id: string;
  url: string;
  thumb: string;
  stage: Stage;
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
