import { GROUPS } from "@/config/services";
import type { Lang } from "@/i18n";
import { resolveCover, type CoverRow } from "./covers";
import { getDisplayTitle } from "./display-title";
import { getPublished, getServiceCounts } from "./published-server";

/** Sampul kartu group. Gambar unggahan tidak punya `slug` (tanpa tautan) dan `name`-nya boleh kosong. */
export interface GroupCover {
  url: string;
  slug?: string;
  name: string;
  /** Nilai CSS object-position. */
  position: string;
}

export interface HomeSummary {
  /** Jumlah proyek published per sub-layanan dan per group (dari getServiceCounts, cache 60 detik). */
  counts: Record<string, number> | null;
  covers: Record<string, GroupCover | undefined>;
}

/** Pilihan cover dari admin, tanpa cache supaya perubahan langsung tampil. Gagal atau migrasi 007 belum jalan: semua otomatis. */
async function fetchCoverRows(): Promise<CoverRow[]> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return [];
  try {
    const res = await fetch(`${url}/rest/v1/service_covers?select=*`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` },
      cache: "no-store",
      signal: AbortSignal.timeout(4000),
    });
    return res.ok ? ((await res.json()) as CoverRow[]) : [];
  } catch {
    return [];
  }
}

/**
 * Ringkasan ringan untuk beranda, dihitung di server dari data cache bersama: jumlah per layanan dan sampul kartu group.
 * Seluruh data proyek TIDAK dikirim ke klien di beranda. Gagal: counts null (kartu tetap tampil).
 */
export async function fetchHomeSummary(lang: Lang): Promise<HomeSummary> {
  const [rows, counts, chosen] = await Promise.all([getPublished(), getServiceCounts(), fetchCoverRows()]);
  const covers: HomeSummary["covers"] = {};
  for (const g of GROUPS) {
    const cover = resolveCover(g.slug, chosen.find((c) => c.group_slug === g.slug), rows ?? []);
    covers[g.slug] = cover && {
      url: cover.url,
      slug: cover.project?.slug,
      name: cover.project ? getDisplayTitle(cover.project, rows ?? [], lang) : cover.label,
      position: cover.position,
    };
  }
  return { counts, covers };
}
