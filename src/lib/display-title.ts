import { scopeLabel } from "@/config/scope-labels";
import type { Lang } from "@/i18n";
import { displayName, placeShort } from "./display";
import type { Project } from "./types";

/** Data minimum untuk menghitung judul (dipenuhi Project maupun PublishedRow). */
export type TitleSource = Pick<Project, "slug" | "name" | "city" | "province" | "year" | "scope"> & Partial<Pick<Project, "status_data">>;

/** Nama untuk pembandingan: huruf besar/kecil, spasi, dan tanda baca diabaikan; koma/titik desimal dipertahankan (3,3 bukan 33). */
const nameKey = (name: string) =>
  name
    .toLowerCase()
    .replace(/(\d)[.,](?=\d)/g, "$1d")
    .replace(/[^\p{L}\p{N}]+/gu, "");

const groupBy = <T,>(items: T[], key: (item: T) => string): T[][] => {
  const out = new Map<string, T[]>();
  for (const item of items) {
    const k = key(item);
    const group = out.get(k);
    if (group) group.push(item);
    else out.set(k, [item]);
  }
  return [...out.values()];
};

function buildTitles(all: readonly TitleSource[], lang: Lang): Map<string, string> {
  const published = all.filter((p) => p.status_data !== "draft");
  const titles = new Map<string, string>();

  for (const twins of groupBy(published, (p) => nameKey(p.name))) {
    if (twins.length < 2) continue;
    // Tahap demi tahap; tahap berikutnya hanya untuk judul yang masih kembar.
    let items = twins.map((p) => {
      const label = scopeLabel(p.scope, lang);
      const base = label ? `${displayName(p)} · ${label}` : displayName(p);
      return { p, base, extra: label ? [] : [String(p.year)] };
    });
    const render = (i: (typeof items)[number]) => (i.extra.length ? `${i.base} (${i.extra.join(", ")})` : i.base);
    const refine = (more: (i: (typeof items)[number]) => string) => {
      const stillSame = new Set(groupBy(items, render).filter((g) => g.length > 1).flat());
      items = items.map((i) => {
        const add = stillSame.has(i) ? more(i) : "";
        return add && !i.extra.includes(add) ? { ...i, extra: [...i.extra, add] } : i;
      });
    };
    // 1) tahun; 2) kota (lingkup dan tahun sama), kecuali judulnya sudah memuat kota
    refine((i) => String(i.p.year));
    refine((i) => (i.base.includes(placeShort(i.p)) ? "" : placeShort(i.p)));
    // 3) pilihan terakhir (semua sama): nomor urut menurut slug
    for (const same of groupBy(items, render).filter((g) => g.length > 1)) {
      same.sort((a, b) => a.p.slug.localeCompare(b.p.slug)).forEach((i, n) => i.extra.push(`#${n + 1}`));
    }
    for (const i of items) titles.set(i.p.slug, render(i));
  }
  return titles;
}

// Dihitung sekali per daftar proyek (daftar, peta, dan drawer memakai array yang sama).
const cache = new WeakMap<readonly TitleSource[], Partial<Record<Lang, Map<string, string>>>>();

/**
 * Judul proyek yang tampil ke pengunjung. Dihitung saat tampil; kolom `name` tidak pernah diubah (halaman admin memakainya apa adanya).
 * `allProjects` harus SELURUH proyek published (bukan hasil filter), supaya judul tidak berubah saat difilter.
 * Nama yang muncul lebih dari sekali diberi pembeda: " · <lingkup>", lalu "(tahun)", lalu "(tahun, kota)".
 */
export function getDisplayTitle(project: TitleSource, allProjects: readonly TitleSource[], lang: Lang = "id"): string {
  let perLang = cache.get(allProjects);
  if (!perLang) cache.set(allProjects, (perLang = {}));
  const titles = (perLang[lang] ??= buildTitles(allProjects, lang));
  return titles.get(project.slug) ?? displayName(project);
}

const loose = (s: string) =>
  s
    .toLowerCase()
    .replace(/[·()]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** Pencarian teks pada nama asli ATAU judul tampilan (bahasa mana pun; tanda "·" dan kurung boleh tidak diketik). */
export function matchesTitle(project: TitleSource, allProjects: readonly TitleSource[], query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  if (project.name.toLowerCase().includes(needle)) return true;
  return (["id", "en"] as const).some((lang) => loose(getDisplayTitle(project, allProjects, lang)).includes(loose(needle)));
}
