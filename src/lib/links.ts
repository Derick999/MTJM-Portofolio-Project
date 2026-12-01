import { SITE } from "@/config/site";
import type { Lang } from "@/i18n";

/** Lokasi tautan ke web utama (nilai utm_content). */
export type LinkSpot = "hero" | "cta" | "faq" | "nav" | "proyek";
/** Halaman tujuan di web utama; alamat tiap bahasa diatur di SITE.mainSite. */
export type MainPage = "home" | "contact";

/**
 * SATU-SATUNYA cara membuat tautan ke web utama: memilih halaman sesuai bahasa lalu menambahkan UTM supaya kunjungan dari
 * portofolio bisa dilacak. utm_source dan utm_campaign diatur di SITE.utm.
 */
export function mainSiteHref(spot: LinkSpot, lang: Lang = "id", page: MainPage = "home"): string {
  const u = new URL(SITE.mainSite[lang][page], SITE.url);
  u.searchParams.set("utm_source", SITE.utm.source);
  u.searchParams.set("utm_medium", SITE.utm.medium);
  u.searchParams.set("utm_campaign", SITE.utm.campaign);
  u.searchParams.set("utm_content", spot);
  return u.toString();
}
