import type { ReactNode } from "react";
import { AbsoluteFill, Easing, Img, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { CONFIG, sec } from "../config";
import { CLOSING_T, MAIN } from "../config.main";
import manifest from "../mainSiteManifest.json";
import {
  CLICKS_A,
  CLICKS_B,
  HOME_LOADED_FRAME,
  NAV_TIMELINE,
  OPEN_FRAME,
  PAGES,
  PAGE_ID,
  SCENE4_MAIN_SCRIPT,
  at,
  cursorAAt,
  cursorAOpacity,
  cursorBAt,
  cursorBOpacity,
  scrollOf,
  type PageKey,
} from "../script.main";
import { clickFrames, cursorAt, scene4State } from "../script";
import { COLORS, FONT } from "../theme";
import { BrowserWindow } from "../ui/BrowserWindow";
import { CursorView } from "../ui/Cursor";
import { SearchPage } from "../ui/SearchPage";
import { WIN } from "../ui/layout";

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const K = WIN.w / MAIN.shotCssWidth; // px layar per px CSS tangkapan

type PageId = keyof typeof manifest.pages;
type NavId = keyof typeof manifest.nav;

/** Potongan gambar asli dari situs (keadaan menu, header sticky) pada koordinat jendela (px CSS). */
const NavClip = ({ id, opacity = 1 }: { id: NavId; opacity?: number }) => {
  const n = manifest.nav[id];
  return <Img src={staticFile(n.file.slice(1))} style={{ position: "absolute", left: n.x * K, top: n.y * K, width: n.w * K, height: n.h * K, opacity, pointerEvents: "none" }} />;
};

/**
 * Tangkapan layar asli, selebar halaman jendela; `scrollCss` = posisi gulir (px CSS tangkapan). Header web utama bersifat sticky:
 * saat halaman bergulir, potongan header asli (isi halaman disembunyikan) ditumpuk tetap di atas.
 */
export const Screenshot = ({ id, scrollCss }: { id: PageId; scrollCss: number }) => {
  const shot = manifest.pages[id];
  const hdr = `header-${id}` as NavId;
  return (
    <div style={{ position: "absolute", inset: 0, overflow: "hidden", background: "#ffffff" }}>
      <div style={{ position: "absolute", left: 0, top: 0, width: WIN.w, transform: `translateY(${-scrollCss * K}px)` }}>
        <Img src={staticFile(shot.file.slice(1))} style={{ display: "block", width: WIN.w, height: (shot.height / shot.width) * WIN.w }} />
      </div>
      {scrollCss > 0.5 && manifest.nav[hdr] ? <NavClip id={hdr} /> : null}
    </div>
  );
};

const textStyle = (f9: number, atSec: number, u: number) => {
  const p = clamp01((f9 - atSec) / MAIN.closing.textFade);
  const e = Easing.out(Easing.cubic)(p);
  return { opacity: e, transform: `translateY(${(1 - e) * 14 * u}px)` };
};

/** Penutup: logo dalam kartu putih (fade + skala 0.95 -> 1.0), lalu teks (config.main closing) dan tagline bertahap, lalu fade out ke navy. */
const ClosingCard = ({ f9, u }: { f9: number; u: number }) => {
  const C = MAIN.closing;
  if (f9 < CLOSING_T.logoStart) return null;
  const lp = Easing.out(Easing.cubic)(clamp01((f9 - CLOSING_T.logoStart) / C.logo.fadeSeconds));
  const out = 1 - clamp01((f9 - CLOSING_T.fadeOutStart) / C.fadeOut);
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", fontFamily: FONT, opacity: out }}>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", marginTop: -20 * u }}>
        <div
          style={{
            width: C.logo.cardWidth * u,
            padding: `${30 * u}px ${44 * u}px`,
            background: "#ffffff",
            borderRadius: 30 * u,
            boxShadow: "0 24px 70px rgba(0,0,24,0.45), 0 4px 14px rgba(0,0,24,0.25)",
            opacity: lp,
            transform: `scale(${lerp(C.logo.fromScale, 1, lp)})`,
            boxSizing: "border-box",
          }}
        >
          <Img src={staticFile(CONFIG.logoFile)} style={{ display: "block", width: "100%", height: "auto" }} />
        </div>
        <div style={{ marginTop: 62 * u, fontSize: 78 * u, fontWeight: 600, letterSpacing: "0.005em", color: "#ffffff", whiteSpace: "nowrap", ...textStyle(f9, CLOSING_T.text, u) }}>{C.text}</div>
        {C.showTagline && (
          <div style={{ marginTop: 22 * u, fontSize: 34 * u, fontWeight: 400, letterSpacing: "0.04em", color: "rgba(255,255,255,0.82)", ...textStyle(f9, CLOSING_T.tagline, u) }}>{C.tagline}</div>
        )}
      </div>
    </AbsoluteFill>
  );
};

/**
 * Adegan 4-9 composition MainSite (frame sejak awal adegan 4): satu jendela browser sepanjang adegan. Pencarian -> Home (menggulir ke
 * "Our Services") -> kursor ke menu Project (hover, klik, dropdown, klik List) -> daftar proyek -> galeri -> Home bagian logo klien ->
 * klik Contact -> layar mengecil ke navy, logo, teks penutup. Halaman = tangkapan layar asli; keadaan menu = potongan gambar dari situs asli.
 */
export const SceneMain = () => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const u = Math.min(width, height) / 1080;
  const S = CONFIG.scene4;
  const steps = SCENE4_MAIN_SCRIPT;
  const state = scene4State(frame, steps);
  const results = MAIN.search.results;
  const C = MAIN.closing;

  const bg = clamp01((frame - sec(S.backdrop.navyFrom)) / sec(S.backdrop.navyDuration));
  const slide = Easing.out(Easing.poly(5))(clamp01(frame / sec(S.slideUp.duration)));
  const fly = Easing.inOut(Easing.cubic)(clamp01((frame - sec(S.straighten.start)) / sec(S.straighten.duration)));
  const push = 1 + 0.045 * Easing.inOut(Easing.sin)(clamp01((frame - sec(1.2)) / sec(4.8)));
  const fit = Math.min(1, (width * 0.88) / WIN.w, (height * 0.88) / WIN.h);

  const T = S.tilt;
  const tx = lerp(T.x, 0, fly);
  const ty = lerp(S.slideUp.fromY, T.y, slide) * (1 - fly);
  const tz = lerp(T.z, 0, fly);
  const ry = lerp(T.rotY, 0, fly);
  const rx = lerp(T.rotX, 0, fly);
  const rz = lerp(T.rotZ, 0, fly);

  // adegan 5: jendela mengecil sedikit (komposisi sama dengan composition lama); adegan 9: mengecil ke navy
  const s5 = at("s5", 0);
  const settle = Easing.inOut(Easing.cubic)(clamp01((frame - s5) / sec(CONFIG.scene58.settleSeconds)));
  const f9 = (frame - at("s9", 0)) / 30; // detik sejak awal adegan 9
  const shrinkK = Easing.inOut(Easing.cubic)(clamp01((f9 - CLOSING_T.shrinkStart) / C.shrink.seconds));
  const scale = lerp(fit * push, fit * CONFIG.scene58.windowScale, settle) * lerp(1, C.shrink.toScale, shrinkK);
  const shiftY = -CONFIG.scene58.windowShiftY * u * settle * (1 - shrinkK);

  // --- halaman yang tampil -------------------------------------------------------------------------------------
  const homeShown = frame >= HOME_LOADED_FRAME - sec(0.1);
  let activeIdx = -1;
  PAGES.forEach((p, i) => {
    if (frame >= p.at) activeIdx = i;
  });
  const entry = activeIdx >= 0 ? PAGES[activeIdx] : null;
  const pT = entry ? clamp01((frame - entry.at) / sec(entry.seconds)) : 1;
  const prevKey: PageKey = activeIdx > 0 ? PAGES[activeIdx - 1].key : "home";
  const curKey: PageKey = entry ? entry.key : "home";
  const dipSwitched = entry?.kind === "dip" ? pT >= 0.5 : true;
  const shownKey: PageKey = !entry ? "home" : entry.kind === "dip" ? (dipSwitched ? curKey : prevKey) : curKey;
  const metaKey = PAGE_ID[shownKey] as keyof typeof MAIN.pageMeta;

  const loaded = state.navigating > 0.35;
  const inSearch = !homeShown;
  const tabTitle = inSearch
    ? loaded
      ? results[0].title
      : state.results > 0.5
        ? MAIN.searchQuery
        : CONFIG.search.tabTitleBefore
    : MAIN.pageMeta[metaKey].tab;
  const address = inSearch
    ? loaded
      ? results[0].url
      : state.results > 0
        ? `search?q=${MAIN.searchQuery.replace(/ /g, "+")}`
        : CONFIG.search.addressBefore
    : MAIN.pageMeta[metaKey].address;
  const progress = inSearch ? (state.navigating > 0 ? state.navigating : 0) : entry?.kind === "dip" && pT < 1 ? pT : 0;

  const reveal = 1 - clamp01((frame - HOME_LOADED_FRAME) / sec(0.35)); // putih (pemuatan pertama) memudar menjadi Home
  const dipWhite = entry?.kind === "dip" ? 1 - Math.abs(2 * pT - 1) : 0;

  const renderPage = (key: PageKey) => <Screenshot id={PAGE_ID[key]} scrollCss={scrollOf(key, frame)} />;

  let pageNode: ReactNode;
  if (inSearch) {
    pageNode = <SearchPage frame={frame} state={state} results={results} />;
  } else if (!entry) {
    pageNode = renderPage("home");
  } else if (entry.kind === "fade") {
    pageNode = (
      <>
        {renderPage(prevKey)}
        <div style={{ position: "absolute", inset: 0, opacity: Easing.inOut(Easing.cubic)(pT) }}>{renderPage(curKey)}</div>
      </>
    );
  } else {
    pageNode = renderPage(dipSwitched ? curKey : prevKey);
  }

  // keadaan menu dari situs asli (hover / dropdown), menutupi header pada posisi aslinya
  const navNow = NAV_TIMELINE.find((n) => frame >= n.from && frame < n.until);

  // --- kursor -------------------------------------------------------------------------------------------------
  const cur4 = cursorAt(frame, steps);
  const clicks4 = clickFrames(steps).map((c) => ({ frame: c, ...cursorAt(c, steps) }));
  const cursor4Opacity = clamp01((frame - sec(0.3)) / sec(0.25)) * (1 - clamp01((frame - (OPEN_FRAME + sec(0.9))) / sec(0.5)));
  const curA = cursorAAt(frame);
  const curB = cursorBAt(frame);

  const windowLayerOpacity = 1 - shrinkK;
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ opacity: bg, background: `radial-gradient(ellipse at 50% 45%, #14186a 0%, ${COLORS.navyDeep} 55%, #02030f 100%)` }} />
      {/* latar penutup: navy dari config, dengan kilau pelan yang tetap bergerak */}
      <AbsoluteFill
        style={{
          opacity: shrinkK,
          background: `radial-gradient(ellipse at ${50 + 5 * Math.sin(frame / 70)}% ${46 + 3 * Math.cos(frame / 90)}%, rgba(29,199,244,0.14) 0%, rgba(29,199,244,0) 55%), ${C.background}`,
        }}
      />
      <AbsoluteFill style={{ perspective: 1900, perspectiveOrigin: "50% 50%", opacity: windowLayerOpacity, filter: shrinkK > 0 ? `brightness(${1 - 0.4 * shrinkK})` : undefined }}>
        <div
          style={{
            position: "absolute",
            left: "50%",
            top: "50%",
            width: WIN.w,
            height: WIN.h,
            transformStyle: "preserve-3d",
            transform: `translate(-50%, -50%) translate3d(${tx}px, ${ty + shiftY}px, ${tz}px) rotateY(${ry}deg) rotateX(${rx}deg) rotateZ(${rz}deg) scale(${scale})`,
          }}
        >
          <BrowserWindow tabTitle={tabTitle} address={address} progress={progress}>
            {pageNode}
            {navNow && homeShown ? <NavClip id={navNow.state as NavId} /> : null}
            {/* putih = pemuatan halaman (hasil pencarian -> Home, klik List -> daftar proyek, klik Contact -> halaman Contact) */}
            <div style={{ position: "absolute", inset: 0, background: "#ffffff", opacity: homeShown ? Math.max(reveal, dipWhite) : 0, pointerEvents: "none" }} />
          </BrowserWindow>
          <CursorView frame={frame} x={cur4.x} y={cur4.y} clicks={clicks4} opacity={cursor4Opacity} />
          <CursorView frame={frame} x={curA.x} y={curA.y} clicks={CLICKS_A} opacity={cursorAOpacity(frame)} />
          <CursorView frame={frame} x={curB.x} y={curB.y} clicks={CLICKS_B} opacity={cursorBOpacity(frame)} />
        </div>
      </AbsoluteFill>

      <ClosingCard f9={f9} u={u} />
    </AbsoluteFill>
  );
};

