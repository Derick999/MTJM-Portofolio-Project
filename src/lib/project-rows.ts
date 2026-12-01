import { legacyToServices } from "@/config/services";
import type { Project } from "./types";

/** Bentuk baris tabel projects + foto dari Supabase (select "*, project_photos(url, sort_order)"). */
export interface ProjectRow extends Omit<Project, "photos" | "owner" | "customer" | "location_precision" | "description_en"> {
  // kolom migrasi 005; bisa belum ada atau null
  description_en?: string | null;
  // kolom hasil migrasi 004a; bisa belum ada bila migrasi belum dijalankan
  owner?: string | null;
  customer?: string | null;
  location_precision?: Project["location_precision"] | null;
  project_photos: { url: string; sort_order: number }[] | null;
}

export const PROJECT_SELECT = "*, project_photos(url, sort_order)";

export function fromRow(r: ProjectRow): Project {
  const { project_photos, ...rest } = r;
  return {
    ...rest,
    owner: rest.owner ?? "",
    description_en: rest.description_en ?? "",
    customer: rest.customer ?? "",
    location_precision: rest.location_precision ?? "city",
    // proyek yang belum di-backfill (migrasi 004 belum dijalankan) memakai tebakan dari category lama
    services: rest.services?.length ? rest.services : legacyToServices(rest.category, rest.name),
    photos: (project_photos ?? []).sort((a, b) => a.sort_order - b.sort_order).map((p) => p.url),
  };
}
