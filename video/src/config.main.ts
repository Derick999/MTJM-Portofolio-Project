// Konfigurasi composition "MainSite" (video promosi WEB UTAMA MTJM). Terpisah dari config.ts (video web portofolio).
// SEMUA teks, angka, alamat web, nama halaman, dan durasi video MainSite dibaca dari file ini. Adegan 1-3 memakai ulang CONFIG di
// config.ts (tanpa perubahan visual). Urutan interaksi kursor ada di script.main.ts.
// Posisi elemen di layar TIDAK ditulis di sini: capture-main.ts mengukurnya dari situs (assets/main-site/targets.json).
//
// Situs berubah? Jalankan `npm run capture:main`, lalu `npm run preview:main`. Bila capture gagal menyebut sebuah elemen,
// sesuaikan `capture.targets` di bawah.

import { EARTH_FADE_IN_AT_SEC } from "./config.ts";

/**
 * Pergeseran waktu: teks pembuka dibuang, jadi Bumi langsung fade in di detik 0 dan adegan 3 mulai lebih awal sebanyak ini
 * (= lama teks pembuka + jeda di config.ts). Waktu Bumi/titik/kamera di dalam adegan 2-3 TIDAK diubah.
 */
export const SHIFT = EARTH_FADE_IN_AT_SEC;

/** Lebar tangkapan layar (px CSS) dan lebar viewport saat menangkap. */
const CAPTURE_WIDTH = 1920;

/** Adegan 3 (titik proyek + counter) di video lama mulai di detik 16. */
const SCENE3_START = 16 - SHIFT;
/** Lama adegan 3 di MainSite (detik). Teks layanan dibuang, jadi counter muncul lebih awal dan adegan berakhir lebih cepat. */
const SCENE3_SECONDS = 8;

/** Adegan 4 mulai di sini (detik dari awal video). */
const S4 = SCENE3_START + SCENE3_SECONDS;

/**
 * Gulir Home (adegan 5): SATU gerakan tanpa putus dari hero ke tiap bagian berikut, berhenti sebentar (`hold`) dengan perlambatan kecil.
 * `startAt` = jeda awal; `seconds` = lama gulir menuju bagian itu; `tail` = berhenti di footer sebelum adegan berikutnya.
 * Tujuan gulir dihitung dari posisi bagian di targets.json.
 */
const HOME_SCROLL = {
  startAt: 0.6,
  hold: 0.6,
  tail: 1.0,
  sections: [
    { to: "services", seconds: 4.2 },
    { to: "projects", seconds: 3.0 },
    { to: "clients", seconds: 1.8 },
    { to: "footer", seconds: 1.4 },
  ],
} as const;
const HOME_SCROLL_TOTAL =
  HOME_SCROLL.startAt + HOME_SCROLL.sections.reduce((n, x) => n + x.seconds, 0) + HOME_SCROLL.hold * (HOME_SCROLL.sections.length - 1) + HOME_SCROLL.tail;

/** Adegan 6: kursor ke menu Project -> dropdown -> klik List, lalu daftar proyek menggulir. Detik sejak awal adegan 6. */
const MENU = {
  projectArrive: 0.9, // kursor tiba di "Project" (menu menyala)
  projectClick: 1.4, // klik: dropdown terbuka
  listArrive: 2.2, // kursor tiba di "List"
  listClick: 2.7, // klik "List"
  fadeSeconds: 0.6, // crossfade ke halaman daftar proyek
  listScrollStart: 3.7, // daftar mulai menggulir
  listScrollSeconds: 4.9,
  listScrollTo: 2200, // px CSS (dibatasi tinggi halaman)
  seconds: 8.9, // lama adegan 6
} as const;

/** Adegan 7: kursor ke "Contact", klik, halaman Contact tampil. Detik sejak awal adegan 7. */
const CONTACT = {
  cursorMove: 0.7,
  hoverPause: 0.25,
  fadeSeconds: 0.6,
  hold: 0.75, // halaman Contact tampil sebelum penutup
} as const;
const CONTACT_CLICK = CONTACT.cursorMove + CONTACT.hoverPause;
const CONTACT_SECONDS = CONTACT_CLICK + 0.05 + CONTACT.fadeSeconds + CONTACT.hold;

/** Adegan 8 (penutup): layar mengecil ke latar navy, logo, alamat web. Detik sejak awal adegan 8. */
const CLOSING = {
  text: "Visit pt-mtjm.co.id",
  showTagline: true,
  tagline: "Your Technical Partner",
  background: "#14144a", // navy MTJM
  shrink: { seconds: 0.8, toScale: 0.5 },
  logo: { delayAfterShrink: -0.2, fadeSeconds: 0.8, fromScale: 0.95, cardWidth: 560 },
  textGap: 0.4,
  textFade: 0.5,
  holdSeconds: 1.5,
  fadeOut: 0.5,
  silence: 0.5,
} as const;
const C_LOGO = CLOSING.shrink.seconds + CLOSING.logo.delayAfterShrink;
const C_TEXT = C_LOGO + CLOSING.logo.fadeSeconds;
const C_TAG = C_TEXT + CLOSING.textGap;
const C_FADEOUT = (CLOSING.showTagline ? C_TAG : C_TEXT) + CLOSING.textFade + CLOSING.holdSeconds;
/** Waktu turunan penutup (detik sejak awal adegan 8). */
export const CLOSING_T = { shrinkStart: 0, logoStart: C_LOGO, text: C_TEXT, tagline: C_TAG, fadeOutStart: C_FADEOUT, total: C_FADEOUT + CLOSING.fadeOut + CLOSING.silence };

const s = (a: number, len: number) => [a, a + len] as const;
const sc4 = s(S4, 6.0); // pencarian
const sc5 = s(sc4[1], HOME_SCROLL_TOTAL); // Home satu kali gulir
const sc6 = s(sc5[1], MENU.seconds); // menu Project -> List
const sc7 = s(sc6[1], CONTACT_SECONDS); // Contact
const sc8 = s(sc7[1], CLOSING_T.total); // penutup

export interface Subtitle {
  /** detik dari awal VIDEO */
  from: number;
  to: number;
  text: string;
}

export const MAIN = {
  /** Web utama (WordPress). Root berbahasa Indonesia; versi Inggris ada di /en/. */
  siteUrl: "https://pt-mtjm.co.id",
  urlLabel: "pt-mtjm.co.id",
  language: "en", // tangkapan layar memakai versi Inggris

  /** Adegan 4: teks yang diketik di kolom pencarian. */
  searchQuery: "PT Multi Tehnik Jaya Mandiri",
  /** Lama rata-rata per huruf saat mengetik (detik). Sedikit lebih lambat dari natural agar terbaca di LinkedIn. */
  typeCharSeconds: 0.085,
  /**
   * Hasil pencarian tiruan (netral). Judul dan deskripsi diambil dari teks asli web utama (judul halaman, teks footer),
   * hasil pertama = pt-mtjm.co.id yang diklik kursor.
   */
  search: {
    results: [
      {
        title: "Home - PT Multi Tehnik Jaya Mandiri",
        url: "pt-mtjm.co.id",
        description: "EPC Services in Power Plant, Mechanical, Electrical, Civil & Architecture, WTP, Storage Tank & Boiler, Relocation & Dismantling.",
      },
      {
        title: "Services - PT Multi Tehnik Jaya Mandiri",
        url: "pt-mtjm.co.id/en/services",
        description: "MTJM is an EPC general contractors that designs, engineers, and constructs power plant, oil & gas, water treatment, mining, plant and industrial projects.",
      },
    ],
  },

  /** Waktu adegan 4 (detik sejak awal adegan 4): ketikan dimulai di sini; Enter, klik hasil, dan pemuatan halaman menyusul otomatis. */
  scene4Timing: { typeStart: 2.1 },

  /** Lebar tangkapan layar (px CSS). */
  shotCssWidth: CAPTURE_WIDTH,
  scroll: { home: HOME_SCROLL },
  menu: MENU,
  contact: CONTACT,

  /** Jarak (px CSS) antara bawah header sticky dan judul bagian saat gulir berhenti. */
  scrollMargin: 24,

  /** Judul tab dan alamat tiap halaman yang ditampilkan (judul asli halaman web utama). */
  pageMeta: {
    home: { tab: "Home - PT Multi Tehnik Jaya Mandiri", address: "pt-mtjm.co.id/en/home" },
    list: { tab: "List - PT Multi Tehnik Jaya Mandiri", address: "pt-mtjm.co.id/en/list" },
    images: { tab: "Images - PT Multi Tehnik Jaya Mandiri", address: "pt-mtjm.co.id/en/images" },
    contact: { tab: "Contact - PT Multi Tehnik Jaya Mandiri", address: "pt-mtjm.co.id/en/contact" },
  },

  /**
   * Halaman yang ditangkap (scripts/capture-main.ts) dan ditampilkan. `path` relatif terhadap siteUrl; `file` = nama berkas di
   * video/assets/main-site/. `required: true` = capture gagal bila halaman ini tidak bisa ditangkap (dipakai video).
   */
  pages: [
    { id: "home", path: "/en/home/", file: "home.png", required: true },
    { id: "services", path: "/en/services/", file: "services.png", required: false },
    { id: "list", path: "/en/list/", file: "list.png", required: true },
    { id: "images", path: "/en/images/", file: "images.png", required: false }, // wajib otomatis bila showImages = true
    { id: "certificate", path: "/en/certificate/", file: "certificate.png", required: false },
    { id: "contact", path: "/en/contact/", file: "contact.png", required: true },
  ],

  /** Pengambilan tangkapan layar. */
  capture: {
    width: CAPTURE_WIDTH,
    deviceScaleFactor: 2,
    outDir: "assets/main-site",
    /**
     * ELEMEN YANG DIUKUR (disimpan ke targets.json dengan kunci stabil di kiri). Kunci tidak berubah walau tampilan berubah;
     * bila teks di situs diganti, ubah nilai di kanan. Menu/dropdown/tombol = teks persis tautan; bagian = pola judul (regex, tanpa beda huruf besar).
     */
    targets: {
      nav: { home: "Home", services: "Services", project: "Project", certificate: "Certificate", contact: "Contact", about: "About", news: "News" },
      dropdown: { list: "List", images: "Images" }, // item dropdown di bawah "Project"
      buttons: { companyProfile: "Company Profile", language: "ID" },
      sections: { services: "^our services$", projects: "^our projects$", clients: "valued clients|trusted by" },
      footerHeadings: { footerServices: "^services$", footerContact: "get in touch" },
    },
    /** Tautan portofolio yang kelak dipasang di situs (lihat showPortfolioLink). */
    portfolioLinkMatch: "projects.pt-mtjm.co.id",
    /** CSS perbaikan untuk bug tata letak lama situs "Our Services" (jarak saja). Disuntikkan HANYA bila applyFixCss = true. */
    fixCss: "assets/main-site/FIX-for-website.css",
    applyFixCss: false, // bug sudah diperbaiki di situs asli (diperiksa otomatis: tidak ada teks bertumpuk)
    /** Elemen pengganggu yang disembunyikan sebelum menangkap (popup, banner cookie, tombol chat, bilah admin WordPress). */
    hideSelectors: [
      "#wpadminbar",
      "#cookie-notice",
      "#cookie-law-info-bar",
      ".cmplz-cookiebanner",
      ".cky-consent-container",
      ".joinchat",
      ".wa__btn_popup",
      "#tidio-chat",
      ".elementor-popup-modal",
      ".pum-overlay",
      "[class*='chat-widget']",
    ],
  },

  /**
   * Menu/tombol baru ke projects.pt-mtjm.co.id. false = disembunyikan saat capture, jadi video tidak menampilkannya.
   * Ubah ke true SETELAH tautannya dipasang di situs, lalu capture ulang (capture gagal bila tautan belum ada).
   */
  showPortfolioLink: false,

  /**
   * Galeri foto (halaman Images) di adegan 6. false = hanya daftar proyek. Halaman /en/images/ di situs error HTTP 500;
   * aktifkan bila halamannya sudah normal.
   */
  showImages: false,

  /**
   * SUBTITLE: daftar kosong (video tanpa subtitle). Untuk menambah, isi dengan {from, to, text}: `from`/`to` dalam DETIK dari awal video,
   * contoh: { from: 24, to: 28, text: "Your text here." }. Tidak perlu mengubah kode. Waktu adegan: lihat `scenes` di bawah.
   */
  subtitles: [] as readonly Subtitle[],

  /** Penutup (adegan 8). Alamat web dan tagline web utama. */
  closing: CLOSING,

  /** Angka statistik (adegan 3): PLACEHOLDER, revisi setelah dikonfirmasi MTJM. Dipakai dari CONFIG.stats di config.ts. */
  statsNote: "Angka mengikuti CONFIG.stats di config.ts (PLACEHOLDER).",

  /** Adegan 3: counter (Projects/Clients/Locations) muncul di detik ini sejak awal adegan 3; adegan 3 berlangsung `scene3Seconds`. */
  counterStart: 3.6,
  scene3Seconds: SCENE3_SECONDS,

  /** Bumi fade in dari hitam di awal video (detik). Gerak Bumi sesudahnya = gerak di config.ts (globe), tidak diubah. */
  earthFadeInSeconds: 1.0,

  /** Batas adegan (detik dari awal video). Adegan 1-3 = Bumi + titik + counter (0 sampai s4 mulai). */
  scenes: { s4: sc4, s5: sc5, s6: sc6, s7: sc7, s8: sc8 },
  /** Akhir video = akhir penutup. */
  timelineEnd: sc8[1],
} as const;
