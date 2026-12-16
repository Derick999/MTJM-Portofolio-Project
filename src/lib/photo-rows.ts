import { isStage } from "./review/shared";
import { PHOTO_BUCKET } from "./supabase";
import type { PhotoInfo } from "./types";

/** Baris project_photos. Kolom selain url/sort_order baru ada setelah migrasi 006. */
export interface PhotoRow {
  url: string;
  sort_order: number;
  stage?: string | null;
  review_status?: string | null;
  thumb_path?: string | null;
}

/** Hanya foto yang disetujui, urut sort_order. Unggahan pending/ditolak tidak pernah ikut. */
export function publicPhotos(rows: PhotoRow[] | null): { photos: string[]; photoInfo: Record<string, PhotoInfo> } {
  const approved = (rows ?? []).filter((r) => (r.review_status ?? "approved") === "approved").sort((a, b) => a.sort_order - b.sort_order);
  const base = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/${PHOTO_BUCKET}/`;
  return {
    photos: approved.map((r) => r.url),
    photoInfo: Object.fromEntries(
      approved.map((r) => [r.url, { stage: isStage(r.stage) ? r.stage : "progress", thumb: r.thumb_path ? base + r.thumb_path : r.url }]),
    ),
  };
}
