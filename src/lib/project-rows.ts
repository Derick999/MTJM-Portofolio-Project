import { legacyToServices } from "@/config/services";
import { publicPhotos, type PhotoRow } from "./photo-rows";
import type { Project } from "./types";

/** Bentuk baris tabel projects + foto dari Supabase (select "*, project_photos(url, sort_order)"). */
export interface ProjectRow extends Omit<Project, "photos" | "photoInfo" | "owner" | "customer" | "location_precision" | "description_en"> {
  // kolom migrasi 005; bisa belum ada atau null
  description_en?: string | null;
  // kolom hasil migrasi 004a; bisa belum ada bila migrasi belum dijalankan
  owner?: string | null;
  customer?: string | null;
  location_precision?: Project["location_precision"] | null;
  // kolom migrasi 006; bisa belum ada
  owner_visibility_note?: string | null;
  owner_reviewed_at?: string | null;
  project_photos: PhotoRow[] | null;
}

export const PROJECT_SELECT = "*, project_photos(*)";

export function fromRow(r: ProjectRow): Project {
  const { project_photos, owner_visibility_note: _note, owner_reviewed_at: _reviewed, ...rest } = r;
  void _note;
  void _reviewed;
  return {
    ...rest,
    owner: rest.owner ?? "",
    description_en: rest.description_en ?? "",
    customer: rest.customer ?? "",
    location_precision: rest.location_precision ?? "city",
    // proyek yang belum di-backfill (migrasi 004 belum dijalankan) memakai tebakan dari category lama
    services: rest.services?.length ? rest.services : legacyToServices(rest.category, rest.name),
    ...publicPhotos(project_photos),
  };
}
