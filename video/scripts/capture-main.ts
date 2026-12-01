// Mengambil tangkapan layar (full page) web utama MTJM untuk composition MainSite.
// Jalankan: npm run capture:main  (butuh internet). Halaman, lebar, skala, elemen target, dan elemen yang disembunyikan: src/config.main.ts.
// Tangkapan apa adanya: teks dan gambar situs TIDAK diubah; yang disembunyikan hanya elemen pengganggu (popup, cookie, chat, bilah admin)
// dan, bila showPortfolioLink = false, tautan portofolio.
// Keluaran di assets/main-site/: halaman *.png, header sticky, potongan keadaan menu, targets.json (posisi elemen hasil ukur DOM),
// capture-report.json. Bila halaman wajib atau elemen target tidak ditemukan, skrip GAGAL dan hasil lama tidak diubah.
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { chromium, type Page } from "playwright";
import { MAIN } from "../src/config.main.ts";

// sharp dari node_modules project web (sama seperti prepare-main.mjs)
const sharp = createRequire(new URL("../../package.json", import.meta.url))("sharp");

const OUT = path.resolve(MAIN.capture.outDir);
const TMP = path.join(OUT, "_tmp"); // hasil ditulis ke sini dulu; dipindahkan hanya bila semua berhasil
const W = MAIN.capture.width;
const VIEW_H = 900;
const FIX_CSS = MAIN.capture.applyFixCss && existsSync(MAIN.capture.fixCss) ? readFileSync(MAIN.capture.fixCss, "utf8") : "";
mkdirSync(OUT, { recursive: true });
rmSync(TMP, { recursive: true, force: true });
mkdirSync(TMP, { recursive: true });

interface Report {
  id: string;
  url: string;
  file: string;
  status: number | string;
  lang: string;
  cssWidth: number;
  cssHeight: number;
  pxWidth: number;
  pxHeight: number;
  bytes: number;
  brokenImages: string[];
  hidden: number;
  notes: string[];
}
type Rect = { x: number; y: number; w: number; h: number };

const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: { width: W, height: VIEW_H },
  deviceScaleFactor: MAIN.capture.deviceScaleFactor,
  locale: "en-US",
  extraHTTPHeaders: { "Accept-Language": "en-US,en;q=0.9" },
});

const errors: string[] = []; // penyebab capture dianggap gagal
const missing = (what: string, where: string) => errors.push(`Elemen target tidak ditemukan: ${what} di ${where}. Sesuaikan "capture.targets" di src/config.main.ts.`);

const gotoRetry = async (page: Page, url: string) => {
  let res = null;
  for (let attempt = 1; attempt <= 3 && !res; attempt++) {
    try {
      res = await page.goto(url, { waitUntil: "networkidle", timeout: 90000 });
    } catch (e) {
      if (attempt === 3) throw e;
      await page.waitForTimeout(3000);
    }
  }
  return res;
};

const prep = async (page: Page) => {
  const hide = [...MAIN.capture.hideSelectors] as string[];
  if (!MAIN.showPortfolioLink) {
    const a = `a[href*="${MAIN.capture.portfolioLinkMatch}"]`;
    hide.push(a, `li:has(> ${a})`, `.elementor-widget-button:has(${a})`);
  }
  await page.addStyleTag({ content: `${hide.join(",")}{display:none !important;} html,body{scroll-behavior:auto !important}` });
  if (FIX_CSS) await page.addStyleTag({ content: FIX_CSS });
};

const toTop = async (page: Page) => {
  for (let i = 0; i < 12; i++) {
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await page.waitForTimeout(300);
    if ((await page.evaluate(() => window.scrollY)) === 0) return;
  }
};

/** Muat semua isi: gulir sampai bawah (lazy load), tunggu peta, hentikan slider di slide pertama, kembali ke atas. */
const settle = async (page: Page) => {
  await page.evaluate(async () => {
    let y = 0;
    while (y < document.documentElement.scrollHeight) {
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 350));
      y += 400;
    }
    document.querySelectorAll("img[loading=lazy], iframe[loading=lazy]").forEach((i) => i.setAttribute("loading", "eager"));
  });
  // peta tertanam baru digambar setelah terlihat di layar
  if (await page.locator("iframe[src*='maps']").count()) {
    await page.locator("iframe[src*='maps']").last().scrollIntoViewIfNeeded();
    await page.waitForTimeout(9000);
  }
  await page.waitForLoadState("networkidle").catch(() => {});
  await toTop(page);
  // slider/carousel: hentikan putar otomatis dan kembali ke slide pertama supaya tangkapan tidak acak
  await page.evaluate(() => {
    for (const el of document.querySelectorAll(".swiper, .swiper-container")) {
      const sw = (el as unknown as { swiper?: { autoplay?: { stop: () => void }; params?: { loop?: boolean }; slideTo: (i: number, s: number) => void; slideToLoop?: (i: number, s: number) => void } }).swiper;
      if (!sw) continue;
      sw.autoplay?.stop();
      if (sw.params?.loop && sw.slideToLoop) sw.slideToLoop(0, 0);
      else sw.slideTo(0, 0);
    }
  });
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(async () => {
    await Promise.all(
      [...document.images].map((i) => (i.complete ? Promise.resolve() : new Promise((r) => { i.addEventListener("load", r); i.addEventListener("error", r); setTimeout(r, 10000); }))),
    );
  });
  await page.waitForTimeout(2500); // animasi masuk teks slider selesai
};

/** Pemeriksaan tampilan: teks bertumpuk, teks terpotong, dan elemen melayang yang menutupi halaman. */
const inspect = (page: Page) =>
  page.evaluate(() => {
    const items: { t: string; r: DOMRect }[] = [];
    const clipped: string[] = [];
    for (const el of document.querySelectorAll<HTMLElement>("body *")) {
      const own = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent ?? "").join("").trim();
      if (!own) continue;
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      if (cs.visibility === "hidden" || cs.display === "none" || cs.opacity === "0" || r.width < 4 || r.height < 4) continue;
      if (r.left < -5 || r.left > window.innerWidth) continue; // slide slider di luar layar
      items.push({ t: own.slice(0, 40), r: new DOMRect(r.left, r.top + scrollY, r.width, r.height) });
      if (/(hidden|clip)/.test(cs.overflow) && (el.scrollWidth > el.clientWidth + 2 || el.scrollHeight > el.clientHeight + 2)) clipped.push(own.slice(0, 40));
    }
    const overlaps: string[] = [];
    for (let i = 0; i < items.length; i++)
      for (let j = i + 1; j < items.length; j++) {
        const a = items[i].r, b = items[j].r;
        const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        if (w > 0 && h > 0 && (w * h) / Math.min(a.width * a.height, b.width * b.height) > 0.3) overlaps.push(`"${items[i].t}" x "${items[j].t}" @y=${Math.round(Math.max(a.top, b.top))}`);
      }
    const header = document.querySelector(".elementor-location-header");
    const covering = [...document.querySelectorAll<HTMLElement>("body *")]
      .filter((e) => {
        const cs = getComputedStyle(e);
        const r = e.getBoundingClientRect();
        return cs.position === "fixed" && cs.visibility !== "hidden" && cs.opacity !== "0" && r.width * r.height > 1500 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth && !header?.contains(e);
      })
      .map((e) => `${e.tagName}.${String(e.className).slice(0, 40)}`);
    return { overlaps: overlaps.slice(0, 20), clipped: clipped.slice(0, 20), covering };
  });

const reports: Report[] = [];
const navManifest: Record<string, { file: string; x: number; y: number; w: number; h: number }> = {};
const targets: {
  capturedAt: string;
  site: string;
  cssWidth: number;
  headerHeight: number;
  nav: Record<string, Rect>;
  dropdown: Record<string, Rect>;
  buttons: Record<string, Rect>;
  sections: Record<string, Rect>;
  portfolio: Rect | null;
} = { capturedAt: new Date().toISOString(), site: MAIN.siteUrl, cssWidth: W, headerHeight: 0, nav: {}, dropdown: {}, buttons: {}, sections: {}, portfolio: null };

for (const p of MAIN.pages) {
  const url = new URL(p.path, MAIN.siteUrl).toString();
  const page = await context.newPage();
  const notes: string[] = [];
  const required = p.required || (p.id === "images" && MAIN.showImages);
  const skip = (status: number | string, why: string) => {
    reports.push({ id: p.id, url, file: p.file, status, lang: "", cssWidth: 0, cssHeight: 0, pxWidth: 0, pxHeight: 0, bytes: 0, brokenImages: [], hidden: 0, notes: [why] });
    console.log(`${p.id.padEnd(12)} DILEWATI  ${why}`);
    if (required) errors.push(`Halaman wajib "${p.id}" (${url}) tidak bisa ditangkap: ${why}`);
  };
  try {
    const res = await gotoRetry(page, url);
    const status = res?.status() ?? "tanpa respons";
    if (!res || !res.ok()) {
      skip(status, `HTTP ${status}: halaman error di situs`);
      continue;
    }
    await prep(page);
    const hidden = await page.evaluate((sels) => sels.reduce((n, s) => n + document.querySelectorAll(s).length, 0), [...MAIN.capture.hideSelectors]);
    await settle(page);

    const info = await page.evaluate(() => ({
      lang: document.documentElement.lang,
      w: document.documentElement.scrollWidth,
      h: document.documentElement.scrollHeight,
      broken: [...document.images].filter((i) => i.complete && i.naturalWidth === 0 && i.currentSrc).map((i) => i.currentSrc),
    }));
    const look = await inspect(page);
    if (look.overlaps.length) notes.push(`teks bertumpuk (${look.overlaps.length}): ${look.overlaps.join(" | ")}`);
    if (look.clipped.length) notes.push(`teks mungkin terpotong (${look.clipped.length}): ${look.clipped.join(" | ")}`);
    if (look.covering.length) notes.push(`elemen melayang menutupi halaman: ${look.covering.join(", ")}`);

    // posisi bagian Home (px CSS dari atas halaman penuh)
    if (p.id === "home") {
      const found = await page.evaluate(
        ({ sections, footerHeadings }) => {
          const R = (e: Element) => {
            const r = e.getBoundingClientRect();
            return { x: Math.round(r.left), y: Math.round(r.top + scrollY), w: Math.round(r.width), h: Math.round(r.height) };
          };
          const seen = (e: Element) => {
            const r = e.getBoundingClientRect();
            return r.width > 0 && r.height > 0 && r.left >= 0 && r.left < innerWidth;
          };
          const heading = (root: ParentNode, pattern: string, minY: number) =>
            [...root.querySelectorAll("h1,h2,h3,h4,h5,h6")].filter((e) => new RegExp(pattern, "i").test(e.textContent?.trim() ?? "") && seen(e) && e.getBoundingClientRect().top + scrollY > minY).pop();
          const out: Record<string, { x: number; y: number; w: number; h: number } | null> = {};
          for (const [k, re] of Object.entries(sections)) {
            const h = heading(document, re, 600); // di bawah slider hero
            out[k] = h ? R(h) : null;
          }
          const footer = document.querySelector(".elementor-location-footer, footer");
          out.footer = footer ? R(footer) : null;
          for (const [k, re] of Object.entries(footerHeadings)) {
            const h = footer ? heading(footer, re, 0) : undefined;
            out[k] = h ? R(h) : null;
          }
          const map = footer?.querySelector("iframe[src*='maps']");
          out.footerMap = map ? R(map) : null;
          return out;
        },
        { sections: { ...MAIN.capture.targets.sections }, footerHeadings: { ...MAIN.capture.targets.footerHeadings } },
      );
      const patterns: Record<string, string> = { ...MAIN.capture.targets.sections, ...MAIN.capture.targets.footerHeadings, footer: "elemen footer", footerMap: "iframe peta di footer" };
      for (const [k, r] of Object.entries(found)) {
        if (r) targets.sections[k] = r;
        else missing(`sections.${k} (${patterns[k]})`, url);
      }
    }

    const file = path.join(TMP, p.file);
    await page.screenshot({ path: file, fullPage: true, animations: "disabled", clip: { x: 0, y: 0, width: W, height: info.h } });

    // Peta tertanam tampil kosong pada tangkapan halaman penuh (iframe di luar layar tidak digambar): tangkap saat terlihat, lalu tempel
    // pada posisi aslinya. Piksel peta = tangkapan asli situs, tidak digambar ulang.
    {
      const maps = page.locator("iframe[src*='maps']");
      const patches: { input: Buffer; left: number; top: number }[] = [];
      // header sticky disembunyikan sementara supaya tidak menutupi peta saat ditangkap
      const headerVisible = (v: boolean) => page.evaluate((v) => document.querySelectorAll<HTMLElement>(".elementor-location-header").forEach((h) => { h.style.opacity = v ? "" : "0"; }), v);
      if (await maps.count()) await headerVisible(false);
      for (let i = 0; i < (await maps.count()); i++) {
        const m = maps.nth(i);
        await m.evaluate((e) => e.scrollIntoView({ block: "center", behavior: "instant" }));
        await page.waitForTimeout(3000);
        const at = await m.evaluate((e) => {
          const r = e.getBoundingClientRect();
          return { x: r.left, y: r.top + scrollY };
        });
        const dsf = MAIN.capture.deviceScaleFactor;
        patches.push({ input: await m.screenshot(), left: Math.round(at.x * dsf), top: Math.round(at.y * dsf) });
      }
      if (patches.length) await headerVisible(true);
      if (patches.length) writeFileSync(file, await sharp(readFileSync(file)).composite(patches).png({ compressionLevel: 9 }).toBuffer());
      await toTop(page);
    }

    // Header sticky (tetap di atas saat menggulir): tangkap sendiri, isi halaman disembunyikan (latar putih), untuk ditumpuk di jendela saat halaman menggulir
    {
      await page.evaluate(() => window.scrollTo({ top: 800, behavior: "instant" }));
      await page.waitForTimeout(800);
      const hdr = await page.evaluate(() => {
        const root = document.querySelector(".elementor-location-header");
        if (!root) return null;
        const fixed = [root, ...root.querySelectorAll("*")].find((e) => getComputedStyle(e).position === "fixed" || getComputedStyle(e).position === "sticky") ?? root;
        const r = fixed.getBoundingClientRect();
        document.documentElement.style.background = "#fff";
        document.body.style.background = "#fff";
        for (const el of document.body.querySelectorAll<HTMLElement>("*")) if (!root.contains(el) && !el.contains(root)) el.style.visibility = "hidden";
        return { top: r.top, height: r.height };
      });
      if (hdr) {
        const H = Math.ceil(hdr.height);
        const hf = `header-${p.id}.png`;
        await page.screenshot({ path: path.join(TMP, hf), clip: { x: 0, y: 0, width: W, height: H } });
        navManifest[`header-${p.id}`] = { file: hf, x: 0, y: 0, w: W, h: H };
        targets.headerHeight = H;
        if (Math.abs(hdr.top) > 1) notes.push(`header sticky tidak menempel di atas (top=${hdr.top})`);
      } else missing("header (.elementor-location-header)", url);
    }

    const buf = readFileSync(file);
    const pxWidth = buf.readUInt32BE(16);
    const pxHeight = buf.readUInt32BE(20);
    if (pxHeight < info.h * MAIN.capture.deviceScaleFactor - 2) notes.push(`tinggi tangkapan (${pxHeight}px) lebih pendek dari halaman: terpotong batas Chromium`);
    if (!info.lang.toLowerCase().startsWith("en")) notes.push(`atribut lang halaman = "${info.lang}" (bukan Inggris)`);
    if (info.w > W + 2) notes.push(`halaman lebih lebar (${info.w}px) dari viewport: tangkapan dipotong ke ${W}px`);

    reports.push({ id: p.id, url, file: p.file, status, lang: info.lang, cssWidth: info.w, cssHeight: info.h, pxWidth, pxHeight, bytes: statSync(file).size, brokenImages: info.broken, hidden, notes });
    console.log(`${p.id.padEnd(12)} ${pxWidth}x${pxHeight}px  ${(statSync(file).size / 1e6).toFixed(1)} MB  lang=${info.lang}  gambar rusak=${info.broken.length}${notes.length ? "  CATATAN: " + notes.join("; ") : ""}`);
  } catch (e) {
    skip("gagal", (e as Error).message.split("\n")[0]);
  } finally {
    await page.close();
  }
}

// --- menu header: posisi item (diukur) dan keadaan hover / dropdown (potongan gambar kecil dari Home) ---
{
  const page = await context.newPage();
  const homeUrl = new URL(MAIN.pages.find((x) => x.id === "home")!.path, MAIN.siteUrl).toString();
  const pad = 0; // potongan tepat pada menu/dropdown: tidak membawa piksel halaman di belakangnya
  const grow = (r: Rect, extra: Rect[] = []): Rect => {
    const all = [r, ...extra];
    const x0 = Math.floor(Math.min(...all.map((a) => a.x)) - pad);
    const y0 = Math.floor(Math.min(...all.map((a) => a.y)) - pad);
    const x1 = Math.max(...all.map((a) => a.x + a.w)) + pad;
    const y1 = Math.max(...all.map((a) => a.y + a.h)) + pad;
    return { x: x0, y: y0, w: Math.floor(x1) - x0, h: Math.floor(y1) - y0 };
  };
  /** Rect tautan terlihat (viewport) dengan teks persis, di antara batas y. */
  const linkRect = (label: string, minTop: number, maxTop: number) =>
    page.evaluate(
      ({ label, minTop, maxTop }) => {
        for (const a of document.querySelectorAll("a")) {
          const r = a.getBoundingClientRect();
          if (r.width > 0 && r.height > 0 && r.top >= minTop && r.top < maxTop && a.textContent?.trim() === label) return { x: r.left, y: r.top, w: r.width, h: r.height };
        }
        return null;
      },
      { label, minTop, maxTop },
    );
  const reset = async () => {
    await gotoRetry(page, homeUrl);
    await prep(page);
    await page.mouse.move(100, 700);
    await page.waitForTimeout(1000);
  };
  const center = (r: Rect) => [r.x + r.w / 2, r.y + r.h / 2] as const;
  const snap = async (id: string, c: Rect) => {
    const file = `nav-${id}.png`;
    await page.screenshot({ path: path.join(TMP, file), clip: { x: c.x, y: c.y, width: c.w, height: c.h } });
    navManifest[id] = { file, ...c };
    console.log(`nav ${id.padEnd(14)} ${c.w}x${c.h} css @${c.x},${c.y}`);
  };

  try {
    await reset();
    for (const [key, label] of Object.entries(MAIN.capture.targets.nav)) {
      const r = await linkRect(label, 0, 200);
      if (r) targets.nav[key] = r;
      else missing(`nav.${key} (teks "${label}")`, homeUrl);
    }
    for (const [key, label] of Object.entries(MAIN.capture.targets.buttons)) {
      const r = await linkRect(label, 0, 200);
      if (r) targets.buttons[key] = r;
      else missing(`buttons.${key} (teks "${label}")`, homeUrl);
    }
    const portfolio = await page.evaluate((m) => {
      const a = [...document.querySelectorAll(`a[href*="${m}"]`)].find((e) => e.getBoundingClientRect().width > 0);
      if (!a) return null;
      const r = a.getBoundingClientRect();
      return { x: r.left, y: r.top, w: r.width, h: r.height };
    }, MAIN.capture.portfolioLinkMatch);
    targets.portfolio = MAIN.showPortfolioLink ? portfolio : null;
    if (MAIN.showPortfolioLink && !portfolio) errors.push(`showPortfolioLink = true, tetapi tautan ke ${MAIN.capture.portfolioLinkMatch} tidak ditemukan di ${homeUrl}.`);

    const { project, contact } = targets.nav;
    if (project) {
      await page.mouse.move(...center(project), { steps: 8 });
      await page.waitForTimeout(900);
      await snap("project-hover", grow(project));
      await page.mouse.down();
      await page.mouse.up();
      await page.waitForTimeout(1100);
      for (const [key, label] of Object.entries(MAIN.capture.targets.dropdown)) {
        const r = await linkRect(label, project.y + project.h - 6, 500);
        if (r) targets.dropdown[key] = r;
        else missing(`dropdown.${key} (teks "${label}", dropdown "Project" setelah diklik)`, homeUrl);
      }
      if (targets.dropdown.list) {
        const clip = grow(project, Object.values(targets.dropdown));
        await snap("project-open", clip);
        await page.mouse.move(...center(targets.dropdown.list), { steps: 6 });
        await page.waitForTimeout(700);
        await snap("list-hover", clip);
      }
    }
    if (contact) {
      await reset();
      await page.mouse.move(...center(contact), { steps: 8 });
      await page.waitForTimeout(900);
      await snap("contact-hover", grow(contact));
    }
  } catch (e) {
    errors.push(`Menu header gagal ditangkap: ${(e as Error).message.split("\n")[0]}`);
  }
  await page.close();
}
await browser.close();

const report = { capturedAt: targets.capturedAt, site: MAIN.siteUrl, applyFixCss: MAIN.capture.applyFixCss, errors, pages: reports };
if (errors.length) {
  writeFileSync(path.join(TMP, "capture-report.json"), JSON.stringify(report, null, 2) + "\n");
  console.error(`\nCAPTURE GAGAL (${errors.length}):\n- ${errors.join("\n- ")}\nHasil lama di ${MAIN.capture.outDir} tidak diubah; hasil sebagian ada di ${path.join(MAIN.capture.outDir, "_tmp")}.`);
  process.exit(1);
}
writeFileSync(path.join(TMP, "nav-states.json"), JSON.stringify(navManifest, null, 2) + "\n");
writeFileSync(path.join(TMP, "targets.json"), JSON.stringify(targets, null, 2) + "\n");
writeFileSync(path.join(TMP, "capture-report.json"), JSON.stringify(report, null, 2) + "\n");
// semua berhasil: ganti hasil lama (hanya berkas buatan skrip ini; FIX-for-website.css dan folder _old tidak disentuh)
for (const f of readdirSync(OUT)) if (/\.(png|json)$/.test(f)) rmSync(path.join(OUT, f));
for (const f of readdirSync(TMP)) renameSync(path.join(TMP, f), path.join(OUT, f));
rmSync(TMP, { recursive: true, force: true });

const total = reports.reduce((n, r) => n + r.bytes, 0);
console.log(`\nTotal ukuran: ${(total / 1e6).toFixed(1)} MB. Posisi elemen: ${path.join(MAIN.capture.outDir, "targets.json")}; laporan: capture-report.json`);
