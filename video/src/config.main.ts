// Konfigurasi composition "MainSite" (video promosi WEB UTAMA MTJM). Terpisah dari config.ts (video web portofolio).
// SEMUA teks, angka, alamat web, nama halaman, dan durasi video MainSite dibaca dari file ini. Adegan 1-3 memakai ulang CONFIG di
// config.ts (tanpa perubahan visual). Urutan interaksi kursor ada di script.main.ts.

import { EARTH_FADE_IN_AT_SEC } from "./config.ts";

/**
 * Pergeseran waktu: teks pembuka dibuang, jadi Bumi langsung fade in di detik 0 dan adegan 3 mulai lebih awal sebanyak ini
 * (= lama teks pembuka + jeda di config.ts). Waktu Bumi/titik/kamera di dalam adegan 2-3 TIDAK diubah.
 */
export const SHIFT = EARTH_FADE_IN_AT_SEC;

/** Adegan 3 (titik proyek + counter) di video lama mulai di detik 16. */
const SCENE3_START = 16 - SHIFT;
/** Lama adegan 3 di MainSite (detik). Teks layanan dibuang, jadi counter muncul lebih awal dan adegan berakhir lebih cepat. */
const SCENE3_SECONDS = 8;

/** Adegan 4 mulai di sini (detik dari awal video). */
const S4 = SCENE3_START + SCENE3_SECONDS;
/** Panjang tiap adegan 4-8 (detik). Ubah untuk mempercepat/memperlambat; semua urutan di script.main.ts mengikuti. */
const LEN = { s4: 6.0, s5: 6.0, s6: 1.6, s7: 5.0, s8: 4.0 } as const;

/** Penutup (adegan 9): semua waktu detik sejak awal adegan 9. */
const CLOSING = {
  text: "Visit pt-mtjm.co.id",
  showTagline: true,
  tagline: "Your Technical Partner",
  background: "#14144a", // navy MTJM
  cursorMove: 0.7, // kursor meluncur ke menu "Contact"
  hoverPause: 0.25, // jeda di atas "Contact" (menyala) sebelum klik
  loadSeconds: 0.7, // halaman Contact dimuat setelah klik
  contactHold: 0.6, // halaman Contact tampil sebentar sebelum layar mengecil
  shrink: { seconds: 0.8, toScale: 0.5 },
  logo: { delayAfterShrink: -0.2, fadeSeconds: 0.8, fromScale: 0.95, cardWidth: 560 },
  textGap: 0.4,
  textFade: 0.5,
  holdSeconds: 1.5,
  fadeOut: 0.5,
  silence: 0.5,
} as const;
const C_CLICK = CLOSING.cursorMove + CLOSING.hoverPause;
const C_SHRINK = C_CLICK + 0.05 + CLOSING.loadSeconds + CLOSING.contactHold;
const C_LOGO = C_SHRINK + CLOSING.shrink.seconds + CLOSING.logo.delayAfterShrink;
const C_TEXT = C_LOGO + CLOSING.logo.fadeSeconds;
const C_TAG = C_TEXT + CLOSING.textGap;
const C_FADEOUT = (CLOSING.showTagline ? C_TAG : C_TEXT) + CLOSING.textFade + CLOSING.holdSeconds;
/** Waktu turunan penutup (detik sejak awal adegan 9). */
export const CLOSING_T = { click: C_CLICK, shrinkStart: C_SHRINK, logoStart: C_LOGO, text: C_TEXT, tagline: C_TAG, fadeOutStart: C_FADEOUT, total: C_FADEOUT + CLOSING.fadeOut + CLOSING.silence };

const s = (a: number, len: number) => [a, a + len] as const;
const sc4 = s(S4, LEN.s4);
const sc5 = s(sc4[1], LEN.s5);
const sc6 = s(sc5[1], LEN.s6);
const sc7 = s(sc6[1], LEN.s7);
const sc8 = s(sc7[1], LEN.s8);
const sc9 = s(sc8[1], CLOSING_T.total);

export interface Subtitle {
  /** detik dari awal VIDEO */
  from: number;
  to: number;
  text: string;
}

export const MAIN = {
  /** Web utama (WordPress). Versi Inggris ada di akar situs; versi Indonesia di /id/. */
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
        url: "pt-mtjm.co.id/services",
        description: "MTJM is an EPC general contractors that designs, engineers, and constructs power plant, oil & gas, water treatment, mining, plant and industrial projects.",
      },
    ],
  },

  /** Waktu adegan 4 (detik sejak awal adegan 4): ketikan dimulai di sini; Enter, klik hasil, dan pemuatan halaman menyusul otomatis. */
  scene4Timing: { typeStart: 2.1 },

  /** Lebar tangkapan layar (px CSS) dan gulir halaman (posisi dalam px CSS tangkapan). */
  shotCssWidth: 1440,
  scroll: {
    /** Adegan 5: Home menggulir dari hero ke bagian "Our Services" (judul bagian di sekitar y=1600). */
    homeToServices: { startAfterScene: 0.7, seconds: 4.0, toY: 1580 },
  },

  /**
   * Posisi elemen pada tangkapan layar (px CSS, lebar 1440), diukur dari DOM web utama. Header web utama bersifat sticky
   * (tetap di atas saat menggulir), jadi posisi menu = posisi pada jendela (y dari atas jendela), tidak ikut gulir.
   * Ubah bila tata letak web utama berubah dan tangkapan diambil ulang.
   */
  targets: {
    /** titik tengah item menu (pada jendela, px CSS) */
    navProject: { x: 820, y: 98 },
    navList: { x: 823, y: 138 }, // item "List" pada dropdown Project
    navContact: { x: 1050, y: 98 },
    headerHeight: 133, // tinggi header sticky (px CSS)
    clientsFrom: 3000, // gulir awal bagian logo klien
    clientsTo: 3660, // judul "We are proud to serve..." di y=3721; grid logo sampai y~4380
  },

  /** Judul tab dan alamat tiap halaman yang ditampilkan (judul asli halaman web utama). */
  pageMeta: {
    home: { tab: "Home - PT Multi Tehnik Jaya Mandiri", address: "pt-mtjm.co.id" },
    list: { tab: "List - PT Multi Tehnik Jaya Mandiri", address: "pt-mtjm.co.id/list" },
    images: { tab: "Images - PT Multi Tehnik Jaya Mandiri", address: "pt-mtjm.co.id/images" },
    contact: { tab: "Contact - PT Multi Tehnik Jaya Mandiri", address: "pt-mtjm.co.id/contact" },
  },

  /**
   * Halaman yang ditangkap (scripts/capture-main.ts) dan ditampilkan. `path` relatif terhadap siteUrl;
   * `file` = nama berkas di video/assets/main-site/. Ubah/tambah halaman di sini lalu jalankan `npm run capture:main`.
   */
  pages: [
    { id: "home", path: "/", file: "home.png" },
    { id: "services", path: "/services/", file: "services.png" },
    { id: "list", path: "/list/", file: "list.png" },
    { id: "images", path: "/images/", file: "images.png" },
    { id: "certificate", path: "/certificate/", file: "certificate.png" },
    { id: "contact", path: "/contact/", file: "contact.png" },
  ],

  /** Pengambilan tangkapan layar. */
  capture: {
    width: 1440,
    deviceScaleFactor: 2,
    outDir: "assets/main-site",
    /** CSS perbaikan untuk bug tata letak asli situs (jarak saja; teks tidak diubah). Disuntikkan sebelum menangkap. Juga untuk diberikan ke pemilik web. */
    fixCss: "assets/main-site/FIX-for-website.css",
    /**
     * Keadaan menu navbar yang ditangkap dari situs asli (hover / dropdown terbuka / hover item dropdown), disimpan sebagai potongan gambar kecil
     * (assets/main-site/nav-*.png) dan ditumpuk pada jendela di posisi aslinya. `x,y,w,h` = kotak potongan (px CSS, viewport posisi atas).
     * `steps`: gerakan mouse (`move` = titik px CSS) dan klik yang dilakukan sebelum mengambil potongan.
     */
    navStates: [
      { id: "project-hover", file: "nav-project-hover.png", x: 757, y: 76, w: 127, h: 42, steps: [{ move: [820, 98] }] },
      { id: "project-open", file: "nav-project-open.png", x: 757, y: 76, w: 131, h: 123, steps: [{ move: [820, 98] }, { click: true }] },
      { id: "list-hover", file: "nav-list-hover.png", x: 757, y: 76, w: 131, h: 123, steps: [{ move: [820, 98] }, { click: true }, { move: [823, 138] }] },
      { id: "contact-hover", file: "nav-contact-hover.png", x: 985, y: 76, w: 125, h: 42, steps: [{ move: [1050, 98] }] },
    ],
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

  /** Adegan opsional: halaman Certificate. Belum dibuat; aktifkan HANYA bila tangkapannya menampilkan sertifikat dan Anda menyetujui. */
  showCertificate: false,

  /**
   * SUBTITLE: daftar kosong (video tanpa subtitle). Untuk menambah, isi dengan {from, to, text}: `from`/`to` dalam DETIK dari awal video,
   * contoh: { from: 24, to: 28, text: "Your text here." }. Tidak perlu mengubah kode. Waktu adegan: lihat `scenes` di bawah.
   */
  subtitles: [] as readonly Subtitle[],

  /** Penutup (adegan 9). Tagline memang tagline web utama. */
  closing: CLOSING,

  /** Angka statistik (adegan 3): PLACEHOLDER, revisi setelah dikonfirmasi MTJM. Dipakai dari CONFIG.stats di config.ts. */
  statsNote: "Angka mengikuti CONFIG.stats di config.ts (PLACEHOLDER).",

  /** Adegan 3: counter (Projects/Clients/Locations) muncul di detik ini sejak awal adegan 3; adegan 3 berlangsung `scene3Seconds`. */
  counterStart: 3.6,
  scene3Seconds: SCENE3_SECONDS,

  /** Bumi fade in dari hitam di awal video (detik). Gerak Bumi sesudahnya = gerak di config.ts (globe), tidak diubah. */
  earthFadeInSeconds: 1.0,

  /** Batas adegan (detik dari awal video). Adegan 1-3 = Bumi + titik + counter (0 sampai s4 mulai). */
  scenes: { s4: sc4, s5: sc5, s6: sc6, s7: sc7, s8: sc8, s9: sc9 },
  /** Akhir video = akhir penutup. */
  timelineEnd: sc9[1],
} as const;
