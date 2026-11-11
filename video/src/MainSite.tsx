import { AbsoluteFill, Audio, Sequence, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import manifest from "./photosManifest.json";
import { CONFIG, EARTH_FADE_IN_AT, sec } from "./config";
import { MAIN } from "./config.main";
import { COLORS, FONT } from "./theme";
import { Scene23Globe } from "./scenes/Scene23Globe";
import { SceneMain } from "./scenes/SceneMain";
import "./web.css";

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

// Composition "MainSite": promosi WEB UTAMA (pt-mtjm.co.id). Adegan 1-3 = Bumi malam + titik proyek + counter (komponen dan gerak yang
// sama dengan Promo, config.ts; tanpa teks pembuka dan tanpa teks layanan), adegan 4-9 = tangkapan layar asli web utama (config.main.ts, script.main.ts).
const S4_START = sec(MAIN.scenes.s4[0]);
const GLOBE_END = S4_START + sec(CONFIG.scene4.backdrop.globeEnd);

/** Subtitle dari MAIN.subtitles (daftar kosong = tanpa subtitle). `from`/`to` dalam detik dari awal video. */
const Subtitles = () => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const u = Math.min(width, height) / 1080;
  return (
    <>
      {MAIN.subtitles.map((c) => {
        const op = clamp01((frame - sec(c.from)) / sec(0.4)) * (1 - clamp01((frame - (sec(c.to) - sec(0.3))) / sec(0.3)));
        if (op <= 0.001) return null;
        return (
          <div
            key={`${c.from}-${c.text}`}
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              bottom: 52 * u,
              textAlign: "center",
              fontFamily: FONT,
              fontWeight: 500,
              fontSize: 54 * u,
              letterSpacing: "0.01em",
              color: COLORS.white,
              opacity: op,
              transform: `translateY(${(1 - op) * 10 * u}px)`,
              textShadow: "0 3px 22px rgba(0,0,12,0.8)",
            }}
          >
            {c.text}
          </div>
        );
      })}
    </>
  );
};

export const MainSite = () => {
  const frame = useCurrentFrame();
  const B = CONFIG.scene4.backdrop;
  const k = clamp01((frame - S4_START) / sec(B.dimSeconds));
  return (
    <AbsoluteFill style={{ background: COLORS.black }}>
      <AbsoluteFill className="legacy-box">
        <AbsoluteFill style={{ filter: k > 0 ? `blur(${k * B.blurPx}px) brightness(${1 - (1 - B.brightness) * k})` : undefined }}>
          <Sequence from={0} durationInFrames={GLOBE_END}>
            {/* waktu internal Bumi dimulai di EARTH_FADE_IN_AT (awal gerak di video lama), jadi gerak identik tetapi mulai di detik 0 */}
            <Scene23Globe from={EARTH_FADE_IN_AT} fadeInSeconds={MAIN.earthFadeInSeconds} showServiceList={false} statsStartSec={MAIN.counterStart} />
          </Sequence>
        </AbsoluteFill>
        {/* Adegan 4-9: jendela browser dengan tangkapan layar asli, lalu penutup */}
        <Sequence from={S4_START} durationInFrames={sec(MAIN.timelineEnd - MAIN.scenes.s4[0])}>
          <SceneMain />
        </Sequence>
        <Subtitles />
      </AbsoluteFill>
      {/* Audio: hanya dirender bila file ada di video/public/audio (music.* / voiceover.*) */}
      {(["music", "voiceover"] as const).map((key) => {
        const src = (manifest.audio as Record<string, string | null>)[key];
        if (!src) return null;
        const a = CONFIG.audio[key];
        const total = sec(MAIN.timelineEnd);
        const fadeFrom = total - sec(a.fadeOutSeconds);
        return <Audio key={key} src={staticFile(src.slice(1))} volume={(f) => a.volume * (f < fadeFrom ? 1 : Math.max(0, (total - f) / sec(a.fadeOutSeconds)))} />;
      })}
    </AbsoluteFill>
  );
};
