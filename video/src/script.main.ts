// Skrip interaksi composition MainSite (terpisah dari script.ts). Semua `frame` = frame sejak awal adegan 4, 30 fps.
// Ubah angka detik untuk mempercepat/memperlambat. Teks, query, halaman, dan posisi elemen ada di config.main.ts.
import { Easing } from "remotion";
import { sec } from "./config";
import { CLOSING_T, MAIN } from "./config.main";
import type { Step } from "./script";
import { WIN } from "./ui/layout";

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
  /** tujuan gulir dalam piksel CSS tangkapan layar (lebar 1440) */
  toY: number;
  duration: number;
}

const ease = Easing.inOut(Easing.cubic);
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** Posisi gulir (px CSS tangkapan) pada frame tertentu: gerak halus (ease in-out) antar segmen, mulai dari `startY`. */
export const scrollAtMain = (frame: number, segs: ScrollSeg[], startY = 0) => {
  let y = startY;
  for (const s of segs) {
    if (frame < s.frame) return y;
    const p = ease(clamp01((frame - s.frame) / s.duration));
    if (p < 1) return y + (s.toY - y) * p;
    y = s.toY;
  }
  return y;
};

/** Satu "tampilan halaman" di jendela. `key` = identitas gulirnya (Home muncul dua kali dengan gulir berbeda). */
export type PageKey = "home" | "list" | "images" | "home2" | "contact";
export const PAGE_ID: Record<PageKey, "home" | "list" | "images" | "contact"> = { home: "home", list: "list", images: "images", home2: "home", contact: "contact" };

export const SCROLL: Record<PageKey, { startY: number; segs: ScrollSeg[] }> = {
  // adegan 5: dari hero ke "Our Services", lalu berhenti (kursor ke menu Project yang sticky)
  home: { startY: 0, segs: [{ frame: at("s5", MAIN.scroll.homeToServices.startAfterScene), toY: MAIN.scroll.homeToServices.toY, duration: sec(MAIN.scroll.homeToServices.seconds) }] },
  list: { startY: 0, segs: [{ frame: at("s7", 0.3), toY: 1700, duration: sec(2.6) }] },
  images: { startY: 0, segs: [{ frame: at("s7", 3.6), toY: 900, duration: sec(1.4) }] },
  home2: { startY: MAIN.targets.clientsFrom, segs: [{ frame: at("s8", 0.7), toY: MAIN.targets.clientsTo, duration: sec(2.9) }] },
  contact: { startY: 0, segs: [] },
};

export const scrollOf = (key: PageKey, frame: number) => scrollAtMain(frame, SCROLL[key].segs, SCROLL[key].startY);

// ---------------------------------------------------------------------------
// Waktu penutup (adegan 9), dalam frame sejak awal adegan 4
// ---------------------------------------------------------------------------
export const S9F = (o: number) => at("s9", o);
export const CONTACT_CLICK = S9F(CLOSING_T.click);

// ---------------------------------------------------------------------------
// Pergantian halaman: "dip" = memuat (putih sebentar), "fade" = crossfade
// ---------------------------------------------------------------------------
export interface PageEntry {
  key: PageKey;
  at: number;
  kind: "dip" | "fade";
  seconds: number;
}

// Klik di menu Project -> dropdown -> klik List (adegan 5-6)
const P_ARRIVE = 5.2; // kursor tiba di "Project" (detik sejak awal adegan 5)
const P_CLICK = 5.7; // klik Project: dropdown terbuka
const L_ARRIVE = 6.5; // kursor tiba di "List"
const L_CLICK = 7.0; // klik List: halaman daftar proyek dimuat
export const LOAD_SECONDS = 0.7;

export const PAGES: PageEntry[] = [
  { key: "list", at: at("s5", L_CLICK + 0.05), kind: "dip", seconds: LOAD_SECONDS },
  { key: "images", at: at("s7", 3.0), kind: "fade", seconds: 0.6 },
  { key: "home2", at: at("s8", 0), kind: "fade", seconds: 0.6 },
  { key: "contact", at: CONTACT_CLICK + sec(0.05), kind: "dip", seconds: MAIN.closing.loadSeconds },
];

// ---------------------------------------------------------------------------
// Kursor adegan 5-6 dan 9: koordinat jendela (menu header sticky = posisi tetap pada jendela, tidak ikut gulir)
// ---------------------------------------------------------------------------
const K = WIN.w / MAIN.shotCssWidth; // px layar per px CSS tangkapan
const winPt = (p: { x: number; y: number }) => ({ x: p.x * K, y: WIN.chrome + p.y * K });
const T = MAIN.targets;
interface Way {
  from: number;
  to: number;
  x: number;
  y: number;
}
const s5 = (o: number) => at("s5", o);
const CURSOR_FROM = { x: WIN.w - 330, y: WIN.chrome + 330 };
const CURSOR_FROM9 = { x: WIN.w - 260, y: WIN.chrome + 420 };

/** Waypoint kursor: dari titik sebelumnya ke titik ini, mulai `from` dan tiba `to`. */
export const CURSOR_A: Way[] = [
  { from: s5(P_ARRIVE - 1.0), to: s5(P_ARRIVE), ...winPt(T.navProject) },
  { from: s5(P_CLICK + 0.2), to: s5(L_ARRIVE), ...winPt(T.navList) },
];
export const CURSOR_B: Way[] = [{ from: S9F(0), to: S9F(CLOSING_T.click - MAIN.closing.hoverPause), ...winPt(T.navContact) }];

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
export const cursorAAt = (frame: number) => path(frame, CURSOR_A, CURSOR_FROM);
export const cursorBAt = (frame: number) => path(frame, CURSOR_B, CURSOR_FROM9);

export const CLICKS_A = [
  { frame: s5(P_CLICK), ...winPt(T.navProject) },
  { frame: s5(L_CLICK), ...winPt(T.navList) },
];
export const CLICKS_B = [{ frame: CONTACT_CLICK, ...winPt(T.navContact) }];

/** Kursor A terlihat dari mendekati Project sampai sebentar setelah klik List; kursor B dari awal adegan 9 sampai penutup mengecil. */
export const cursorAOpacity = (frame: number) => clamp01((frame - s5(P_ARRIVE - 1.0)) / sec(0.3)) * (1 - clamp01((frame - (s5(L_CLICK) + sec(0.5))) / sec(0.3)));
export const cursorBOpacity = (frame: number) => clamp01((frame - S9F(0)) / sec(0.3)) * (1 - clamp01((frame - (CONTACT_CLICK + sec(0.6))) / sec(0.3)));

/** Keadaan menu (potongan gambar dari situs asli) dan kapan tampil. `until` = frame berakhir. Menutupi header di posisi aslinya. */
export type NavState = "project-hover" | "project-open" | "list-hover" | "contact-hover";
export const NAV_TIMELINE: { state: NavState; from: number; until: number }[] = [
  { state: "project-hover", from: s5(P_ARRIVE), until: s5(P_CLICK) },
  { state: "project-open", from: s5(P_CLICK), until: s5(L_ARRIVE) },
  { state: "list-hover", from: s5(L_ARRIVE), until: s5(L_CLICK + 0.05 + LOAD_SECONDS / 2) },
  { state: "contact-hover", from: S9F(CLOSING_T.click - MAIN.closing.hoverPause), until: CONTACT_CLICK + sec(0.05 + MAIN.closing.loadSeconds / 2) },
];
