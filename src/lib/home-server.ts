import { GROUPS } from "@/config/services";
import type { Lang } from "@/i18n";
import { cardPhoto, placeShort, realPhotos } from "./display";
import { getDisplayTitle } from "./display-title";
import { matchesService } from "./filters";
import { getPublished, getServiceCounts, type PublishedRow } from "./published-server";
import { projectLabelColor } from "./service-display";

/** Proyek terbaru berfoto asli untuk hero (hanya data yang dibutuhkan, bukan seluruh proyek). */
export interface LatestProject {
  slug: string;
  name: string;
  city: string;
  label: string;
  photo: string;
}

/** Sampul kartu group: foto asli proyek terbaru dari group itu, dengan nama dan slug untuk keterangan/tautan. */
export interface GroupCover {
  url: string;
  slug: string;
  name: string;
}

export interface HomeSummary {
  /** Jumlah proyek published per sub-layanan dan per group (dari getServiceCounts, cache 60 detik). */
  counts: Record<string, number> | null;
  covers: Record<string, GroupCover | undefined>;
  latest: LatestProject[];
}

const recent = (a: PublishedRow, b: PublishedRow) => b.created_at.localeCompare(a.created_at) || b.year - a.year;

/**
 * Ringkasan ringan untuk beranda, dihitung di server dari data cache bersama: jumlah per layanan, sampul kartu group, dan 3 proyek
 * terbaru berfoto. Seluruh data proyek TIDAK dikirim ke klien di beranda. Gagal: counts null (kartu tetap tampil).
 */
export async function fetchHomeSummary(lang: Lang): Promise<HomeSummary> {
  const [rows, counts] = await Promise.all([getPublished(), getServiceCounts()]);
  const withPhoto = (rows ?? []).filter((r) => realPhotos(r).length > 0).sort(recent);
  const covers: HomeSummary["covers"] = {};
  for (const g of GROUPS) {
    const hit = withPhoto.find((r) => matchesService(r, g.slug));
    covers[g.slug] = hit ? { url: cardPhoto(hit)!, slug: hit.slug, name: getDisplayTitle(hit, rows ?? [], lang) } : undefined;
  }
  const latest = withPhoto.slice(0, 3).map((r) => ({
    slug: r.slug,
    name: getDisplayTitle(r, rows ?? [], lang),
    city: placeShort(r),
    label: projectLabelColor({ services: r.services, category: r.category as never }, lang).label,
    photo: cardPhoto(r)!,
  }));
  return { counts, covers, latest };
}
