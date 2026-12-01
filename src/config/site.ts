// Data perusahaan di satu tempat. TEKS TAMPILAN ada di src/i18n/id.ts dan en.ts (kunci yang sama), bukan di sini.
import { id } from "../i18n/id";

export const SITE = {
  name: "PT Multi Tehnik Jaya Mandiri",
  short: "MTJM",
  /** Website utama perusahaan. */
  url: process.env.NEXT_PUBLIC_COMPANY_URL || "https://pt-mtjm.co.id",
  urlLabel: "pt-mtjm.co.id",
  siteUrl: process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000",
  logo: { src: "/mtjm-logo.jpg", width: 738, height: 225 },
  /** Halaman web utama per bahasa (path relatif terhadap `url`, atau URL penuh). Dipakai mainSiteHref() di src/lib/links.ts. */
  mainSite: {
    id: { home: "/", contact: process.env.NEXT_PUBLIC_COMPANY_CONTACT_URL || "/hubungi/" },
    en: { home: "/en/home/", contact: "/en/contact/" },
  },
  /** Parameter pelacak (UTM) untuk SEMUA tautan ke web utama; dibuat lewat mainSiteHref() di src/lib/links.ts. */
  utm: { source: "portofolio", medium: "web", campaign: "proyek" },

  /** Menu navbar (diikuti tombol bahasa dan tombol Main Website). Label: t(`nav.<key>`). */
  nav: [
    { href: "/", key: "home" },
    { href: "/#layanan", key: "services" },
    { href: "/proyek", key: "projects" },
    { href: "/#faq", key: "faq" },
  ] as const,
  /** Teks Indonesia berikut dipakai video promosi (video/src); web memakai t(). */
  mainSiteButton: id["common.mainSite"],

  /** Tampilkan owner/customer ke publik (kartu: owner, bila kosong customer; drawer: Owner dan Customer). Matikan bila MTJM meminta. */
  showClientNames: true,

  hero: { eyebrow: id["hero.eyebrow"], title: id["hero.title"], text: id["hero.text"], primary: { label: id["hero.primary"], href: "/proyek" } },

  /** Nilai awal angka statistik (dipakai bila database belum terhubung). Diubah admin lewat /admin. */
  statsDefaults: [
    { key: "projects", value: 165, label: id["stats.projects"] },
    { key: "clients", value: 50, label: id["stats.clients"] },
    { key: "locations", value: 20, label: id["stats.locations"] },
  ],

  /** Tautan unduh di penutup halaman hanya tampil bila file ini ada di folder public/. */
  profileFile: "/company-profile.pdf",
};
