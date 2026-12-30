// Aturan cover kartu layanan, dipakai beranda (server) dan /admin/cover supaya preview sama dengan yang tayang.
import { cardPhoto, realPhotos } from "./display";
import { matchesService } from "./filters";
import type { PhotoInfo } from "./types";

/** Baris tabel service_covers (migrasi 007). */
export interface CoverRow {
  group_slug: string;
  source: "project" | "upload";
  url: string;
  label: string;
  pos_x: "left" | "center" | "right";
  pos_y: "top" | "center" | "bottom";
}

interface CoverProject {
  slug: string;
  services: string[];
  year: number;
  created_at: string;
  photos: string[];
  photoInfo?: Record<string, PhotoInfo>;
}

export interface Cover<P> {
  url: string;
  /** Proyek pemilik foto; kosong untuk gambar unggahan. */
  project?: P;
  label: string;
  /** Nilai CSS object-position. */
  position: string;
  /** false = perilaku otomatis (tidak ada pilihan, atau foto pilihan sudah tidak tayang). */
  chosen: boolean;
}

/**
 * `projects` HARUS hanya berisi proyek yang tayang publik: foto pilihan yang dihapus atau disembunyikan tidak ditemukan di sana,
 * sehingga kartu kembali ke otomatis (foto proyek terbaru dari group itu).
 */
export function resolveCover<P extends CoverProject>(group: string, row: CoverRow | undefined, projects: P[]): Cover<P> | undefined {
  if (row) {
    const position = `${row.pos_x} ${row.pos_y}`;
    if (row.source === "upload") return { url: row.url, label: row.label, position, chosen: true };
    const project = projects.find((p) => p.photos.includes(row.url));
    if (project) return { url: row.url, project, label: "", position, chosen: true };
  }
  const project = projects
    .filter((p) => realPhotos(p).length > 0 && matchesService(p, group))
    .sort((a, b) => b.created_at.localeCompare(a.created_at) || b.year - a.year)[0];
  return project && { url: cardPhoto(project)!, project, label: "", position: "center center", chosen: false };
}
