import { Composition } from "remotion";
import { Promo } from "./Promo";
import { MainSite } from "./MainSite";
import { FPS, SCENES, sec } from "./config";
import { MAIN } from "./config.main";

// Adegan 1-9. Durasi akhir mengikuti penutup (CONFIG.scene9).
const DURATION = sec(SCENES.s9[1]);
const MAIN_DURATION = sec(MAIN.timelineEnd);

export const Root = () => (
  <>
    <Composition id="Promo-16x9" component={Promo} durationInFrames={DURATION} fps={FPS} width={1920} height={1080} />
    <Composition id="Promo-1x1" component={Promo} durationInFrames={DURATION} fps={FPS} width={1080} height={1080} />
    <Composition id="MainSite-16x9" component={MainSite} durationInFrames={MAIN_DURATION} fps={FPS} width={1920} height={1080} />
    <Composition id="MainSite-1x1" component={MainSite} durationInFrames={MAIN_DURATION} fps={FPS} width={1080} height={1080} />
  </>
);
