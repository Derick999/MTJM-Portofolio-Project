import type { MetadataRoute } from "next";
import { SITE } from "@/config/site";
import { LANGS, localizeHref } from "@/i18n";
import { getPublished } from "@/lib/published-server";

export const dynamic = "force-dynamic"; // daftar proyek mengikuti database (data di-cache 60 detik oleh getPublished)

// Next.js menulis nilai sitemap apa adanya ke XML, jadi "&" harus di-escape di sini.
const xml = (s: string) => s.replace(/&/g, "&amp;");

/** Beranda, halaman pencarian, dan tiap proyek published, masing-masing dalam dua bahasa (saling ditautkan lewat hreflang). */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const projects = (await getPublished()) ?? [];
  const paths = ["/", "/proyek", ...projects.map((p) => `/proyek?p=${encodeURIComponent(p.slug)}`)];
  const absolute = (path: string) => xml(new URL(path, SITE.siteUrl).toString());
  return paths.flatMap((path) => {
    const languages = { id: absolute(path), en: absolute(localizeHref(path, "en")), "x-default": absolute(path) };
    return LANGS.map((lang) => ({ url: languages[lang], alternates: { languages } }));
  });
}
