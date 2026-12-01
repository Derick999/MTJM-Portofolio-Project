// Skrip interaksi composition MainSite (terpisah dari script.ts). Semua `frame` = frame sejak awal adegan 4, 30 fps.
// Waktu diatur di config.main.ts (HOME_SCROLL, MENU, CONTACT, CLOSING). Posisi elemen dibaca dari targets.json hasil ukur DOM
// (capture-main.ts), jadi tidak ada koordinat yang ditulis tangan di sini.
import { Easing } from "remotion";
import { sec } from "./config";
import { MAIN } from "./config.main";
import manifest from "./mainSiteManifest.json";
import type { Step } from "./script";
import { WIN } from "./ui/layout";

type Rect = { x: number; y: number; w: number; h: number };
/** targets.json (masuk mainSiteManifest.json lewat prepare-main). Posisi menu = pada jendela; posisi bagian = pada halaman penuh. */
const T = manifest.targets as unknown as {
  headerHeight: number;
  nav: Record<"home" | "services" | "project" | "certificate" | "contact" | "about" | "news", Rect>;
  dropdown: Record<"list" | "images", Rect>;
  sections: Record<"services" | "projects" | "clients" | "footer" | "footerServices" | "footerContact" | "footerMap", Rect>;
};
const pagesInfo = manifest.pages as Record<string, { width: number; height: number }>;
const K = WIN.w / MAIN.shotCssWidth; // px layar per px CSS tangkapan
/** Tinggi tampilan jendela dan batas gulir tiap halaman (px CSS tangkapan). */
const VIEW_CSS = (WIN.h - WIN.chrome) / K;
const maxScroll = (id: string) => Math.max(0, (pagesInfo[id] ? (pagesInfo[id].height / pagesInfo[id].width) * MAIN.shotCssWidth : 0) - VIEW_CSS);

const SC = MAIN.scenes;
/** frame (sejak awal adegan 4) untuk `offset` detik setelah awal adegan `scene`. */
export const at = (scene: keyof typeof SC, offset = 0) => sec(SC[scene][0] - SC.s4[0] + offset);

const A = MAIN.scene4Timing;
const typeDuration = MAIN.searchQuery.length * MAIN.typeCharSeconds;
const enterAt = A.typeStart + typeDuration;

/** Adegan 4: klik kolom pencarian, ketik, Enter, klik hasil pertama (pt-mtjm.co.id). */
export const SCENE4_MAIN_SCRIPT: Step[] = [
  { frame: sec(0.9), action: "moveTo", target: "search-field", duration: sec(0.85) },
  { frame: sec(1.85), action: "click", target: "search-field" },
  { frame: sec(A.typeStart), action: "type", target: "search-field", value: MAIN.searchQuery, duration: sec(typeDuration) },
  { frame: sec(enterAt), action: "press", value: "Enter" },
  { frame: sec(enterAt + 0.2), action: "moveTo", target: "result-1", duration: sec(0.65) },
  { frame: sec(enterAt + 0.95), action: "click", target: "result-1" },
];

/** Frame saat hasil pertama diklik, dan saat halaman Home selesai dimuat (putih memudar -> tangkapan layar). */
export const OPEN_FRAME = sec(enterAt + 0.95);
export const HOME_LOADED_FRAME = OPEN_FRAME + sec(0.05) + sec(0.55);

// ---------------------------------------------------------------------------
// Gulir halaman
// ---------------------------------------------------------------------------
export interface ScrollSeg {
  frame: number;
  /** tujuan gulir dalam piksel CSS tangkapan layar */
  toY: number;
  duration: number;
}

// perlambatan lembut di awal/akhir tiap segmen, bagian tengah hampir konstan
const ease = Easing.bezier(0.4, 0.15, 0.6, 0.85);
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** Posisi gulir (px CSS tangkapan) pada frame tertentu: gerak halus antar segmen, mulai dari 0. */
export const scrollAtMain = (frame: number, segs: ScrollSeg[]) => {
  let y = 0;
  for (const s of segs) {
    if (frame < s.frame) return y;
    const p = ease(clamp01((frame - s.frame) / s.duration));
    if (p < 1) return y + (s.toY - y) * p;
    y = s.toY;
  }
  return y;
};

/** Halaman yang tampil di jendela, berurutan: Home -> List -> (Images, opsional) -> Contact. Home tidak muncul lagi setelah berpindah. */
export type PageKey = "home" | "list" | "images" | "contact";

/** Judul bagian berhenti tepat di bawah header sticky. */
const below = (y: number) => y - T.headerHeight - MAIN.scrollMargin;
const HOME_TARGET = {
  services: Math.min(below(T.sections.services.y), maxScroll("home")),
  projects: Math.min(below(T.sections.projects.y), maxScroll("home")),
  // bagian klien utuh di layar, footer belum masuk (tepi bawah jendela = awal footer)
  clients: Math.min(T.sections.footer.y - VIEW_CSS, maxScroll("home")),
  // akhir halaman: daftar layanan, kontak, dan peta di footer
  footer: maxScroll("home"),
};
/** Segmen gulir Home dari config: satu gerakan berurutan, jeda singkat di tiap bagian. */
const homeSegs = (): ScrollSeg[] => {
  const H = MAIN.scroll.home;
  const out: ScrollSeg[] = [];
  let t = H.startAt;
  for (const part of H.sections) {
    out.push({ frame: at("s5", t), toY: HOME_TARGET[part.to], duration: sec(part.seconds) });
    t += part.seconds + H.hold;
  }
  return out;
};

const M = MAIN.menu;
const IMAGES_AT = M.listScrollStart + 2.8; // hanya bila showImages

export const SCROLL: Record<PageKey, ScrollSeg[]> = {
  home: homeSegs(),
  list: [{ frame: at("s6", M.listScrollStart), toY: Math.min(M.listScrollTo, maxScroll("list")), duration: sec(MAIN.showImages ? 2.5 : M.listScrollSeconds) }],
  images: [{ frame: at("s6", IMAGES_AT + 0.5), toY: Math.min(900, maxScroll("images")), duration: sec(1.6) }],
  contact: [],
};

export const scrollOf = (key: PageKey, frame: number) => scrollAtMain(frame, SCROLL[key]);

// ---------------------------------------------------------------------------
// Pergantian halaman (crossfade)
// ---------------------------------------------------------------------------
export interface PageEntry {
  key: PageKey;
  at: number;
  seconds: number;
}

const C = MAIN.contact;
const CONTACT_CLICK_S = C.cursorMove + C.hoverPause; // detik sejak awal adegan 7
export const CONTACT_CLICK = at("s7", CONTACT_CLICK_S);

export const PAGES: PageEntry[] = [
  { key: "list", at: at("s6", M.listClick + 0.05), seconds: M.fadeSeconds },
  ...(MAIN.showImages ? [{ key: "images" as const, at: at("s6", IMAGES_AT), seconds: M.fadeSeconds }] : []),
  { key: "contact", at: CONTACT_CLICK + sec(0.05), seconds: C.fadeSeconds },
];

// ---------------------------------------------------------------------------
// Kursor adegan 6 dan 7: koordinat jendela (menu header sticky = posisi tetap pada jendela, tidak ikut gulir)
// ---------------------------------------------------------------------------
/** Titik tengah elemen (px CSS viewport) dalam koordinat jendela video. */
const winCenter = (r: Rect) => ({ x: (r.x + r.w / 2) * K, y: WIN.chrome + (r.y + r.h / 2) * K });
const P_PROJECT = winCenter(T.nav.project);
const P_LIST = winCenter(T.dropdown.list);
const P_CONTACT = winCenter(T.nav.contact);

interface Way {
  from: number;
  to: number;
  x: number;
  y: number;
}
const s6 = (o: number) => at("s6", o);
const s7 = (o: number) => at("s7", o);
const CURSOR_FROM6 = { x: WIN.w - 330, y: WIN.chrome + 330 };
const CURSOR_FROM7 = { x: WIN.w - 260, y: WIN.chrome + 420 };

/** Waypoint kursor: dari titik sebelumnya ke titik ini, mulai `from` dan tiba `to`. */
const CURSOR_A: Way[] = [
  { from: s6(0), to: s6(M.projectArrive), ...P_PROJECT },
  { from: s6(M.projectClick + 0.2), to: s6(M.listArrive), ...P_LIST },
];
const CURSOR_B: Way[] = [{ from: s7(0), to: s7(C.cursorMove), ...P_CONTACT }];

const moveEase = Easing.bezier(0.45, 0, 0.2, 1);
const path = (frame: number, ways: Way[], start: { x: number; y: number }) => {
  let from = start;
  for (const w of ways) {
    if (frame < w.from) return from;
    const p = clamp01((frame - w.from) / (w.to - w.from));
    if (p < 1) {
      const e = moveEase(p);
      const dx = w.x - from.x;
      const dy = w.y - from.y;
      const len = Math.hypot(dx, dy) || 1;
      const arc = Math.sin(Math.PI * e) * 0.1 * len; // lengkung tipis supaya tidak mekanis
      return { x: from.x + dx * e - (dy / len) * arc, y: from.y + dy * e + (dx / len) * arc };
    }
    from = { x: w.x, y: w.y };
  }
  return from;
};
export const cursorAAt = (frame: number) => path(frame, CURSOR_A, CURSOR_FROM6);
export const cursorBAt = (frame: number) => path(frame, CURSOR_B, CURSOR_FROM7);

export const CLICKS_A = [
  { frame: s6(M.projectClick), ...P_PROJECT },
  { frame: s6(M.listClick), ...P_LIST },
];
export const CLICKS_B = [{ frame: CONTACT_CLICK, ...P_CONTACT }];

/** Kursor A: adegan 6 sampai sebentar setelah klik List; kursor B: adegan 7 sampai halaman Contact tampil. */
export const cursorAOpacity = (frame: number) => clamp01((frame - s6(0)) / sec(0.3)) * (1 - clamp01((frame - (s6(M.listClick) + sec(0.5))) / sec(0.3)));
export const cursorBOpacity = (frame: number) => clamp01((frame - s7(0)) / sec(0.3)) * (1 - clamp01((frame - (CONTACT_CLICK + sec(0.6))) / sec(0.3)));

/** Keadaan menu (potongan gambar dari situs asli) dan kapan tampil. `until` = frame berakhir. Menutupi header di posisi aslinya. */
export type NavState = "project-hover" | "project-open" | "list-hover" | "contact-hover";
export const NAV_TIMELINE: { state: NavState; from: number; until: number }[] = [
  { state: "project-hover", from: s6(M.projectArrive), until: s6(M.projectClick) },
  { state: "project-open", from: s6(M.projectClick), until: s6(M.listArrive) },
  { state: "list-hover", from: s6(M.listArrive), until: s6(M.listClick + 0.05 + M.fadeSeconds) },
  { state: "contact-hover", from: s7(C.cursorMove), until: CONTACT_CLICK + sec(0.05 + C.fadeSeconds) },
];
