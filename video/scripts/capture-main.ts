// Mengambil tangkapan layar (full page) web utama MTJM untuk composition MainSite.
// Jalankan: npm run capture:main  (butuh internet). Daftar halaman, lebar, skala, dan elemen yang disembunyikan: src/config.main.ts.
// Tangkapan apa adanya: teks dan gambar situs TIDAK diubah; yang disembunyikan hanya elemen pengganggu (popup, cookie, chat, bilah admin).
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { chromium } from "playwright";
import { MAIN } from "../src/config.main.ts";

const OUT = path.resolve(MAIN.capture.outDir);
const FIX_CSS = existsSync(MAIN.capture.fixCss) ? readFileSync(MAIN.capture.fixCss, "utf8") : "";
mkdirSync(OUT, { recursive: true });

interface Report {
  id: string;
  url: string;
  file: string;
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

const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: { width: MAIN.capture.width, height: 900 },
  deviceScaleFactor: MAIN.capture.deviceScaleFactor,
  locale: "en-US",
  extraHTTPHeaders: { "Accept-Language": "en-US,en;q=0.9" },
});

const reports: Report[] = [];
const navManifest: Record<string, { file: string; x: number; y: number; w: number; h: number }> = {};
for (const p of MAIN.pages) {
  const url = new URL(p.path, MAIN.siteUrl).toString();
  const page = await context.newPage();
  const notes: string[] = [];
  try {
    let res = null;
    for (let attempt = 1; attempt <= 3 && !res; attempt++) {
      try {
        res = await page.goto(url, { waitUntil: "networkidle", timeout: 60000 });
      } catch (e) {
        if (attempt === 3) throw e;
        await page.waitForTimeout(3000);
      }
    }
    if (!res || !res.ok()) notes.push(`HTTP ${res?.status() ?? "tanpa respons"}`);

    // sembunyikan elemen pengganggu (hanya tampilan; konten situs tidak diubah)
    const hidden = await page.evaluate((sels) => {
      let n = 0;
      const style = document.createElement("style");
      style.textContent = `${sels.join(",")}{display:none !important;}`;
      document.head.appendChild(style);
      for (const s of sels) n += document.querySelectorAll(s).length;
      return n;
    }, [...MAIN.capture.hideSelectors]);

    // perbaikan tata letak (hanya jarak, lihat FIX-for-website.css)
    if (FIX_CSS) await page.addStyleTag({ content: FIX_CSS });

    // gulir sampai bawah supaya gambar lazy load termuat, lalu kembali ke atas
    await page.evaluate(async () => {
      const step = Math.max(400, Math.floor(window.innerHeight * 0.7));
      let y = 0;
      while (y < document.documentElement.scrollHeight) {
        window.scrollTo(0, y);
        await new Promise((r) => setTimeout(r, 250));
        y += step;
      }
      window.scrollTo(0, document.documentElement.scrollHeight);
      await new Promise((r) => setTimeout(r, 600));
      window.scrollTo(0, 0);
    });
    // pastikan benar-benar di atas (scroll-behavior smooth di sebagian halaman membuat header fixed bergeser saat ditangkap)
    await page.addStyleTag({ content: "html,body{scroll-behavior:auto !important}" });
    for (let i = 0; i < 10 && (await page.evaluate(() => window.scrollY)) !== 0; i++) {
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
      await page.waitForTimeout(300);
    }
    await page.waitForLoadState("networkidle").catch(() => {});
    await page.evaluate(() => document.fonts.ready);
    await page.evaluate(async () => {
      const imgs = [...document.images];
      await Promise.all(imgs.map((i) => (i.complete ? Promise.resolve() : new Promise((r) => { i.addEventListener("load", r); i.addEventListener("error", r); setTimeout(r, 8000); }))));
    });
    await page.waitForTimeout(800);

    const info = await page.evaluate(() => ({
      lang: document.documentElement.lang,
      w: document.documentElement.scrollWidth,
      h: document.documentElement.scrollHeight,
      broken: [...document.images].filter((i) => i.complete && i.naturalWidth === 0 && i.currentSrc).map((i) => i.currentSrc),
    }));

    // deteksi teks bertumpuk (dua elemen berisi teks langsung yang kotaknya beririsan >30% dari yang lebih kecil)
    const overlaps = await page.evaluate(() => {
      const items: { t: string; r: DOMRect }[] = [];
      for (const el of document.querySelectorAll("body *")) {
        const own = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent ?? "").join("").trim();
        if (!own) continue;
        const cs = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        if (cs.visibility === "hidden" || cs.display === "none" || cs.opacity === "0" || r.width < 4 || r.height < 4) continue;
        if (r.bottom + scrollY < 0) continue;
        items.push({ t: own.slice(0, 40), r: new DOMRect(r.left, r.top + scrollY, r.width, r.height) });
      }
      const out: string[] = [];
      for (let i = 0; i < items.length; i++)
        for (let j = i + 1; j < items.length; j++) {
          const a = items[i].r, b = items[j].r;
          const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
          const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
          if (w <= 0 || h <= 0) continue;
          if ((w * h) / Math.min(a.width * a.height, b.width * b.height) > 0.3) out.push(`"${items[i].t}" x "${items[j].t}" @y=${Math.round(Math.max(a.top, b.top))}`);
        }
      return out.slice(0, 20);
    });
    if (overlaps.length) notes.push(`teks bertumpuk (${overlaps.length}): ${overlaps.join(" | ")}`);

    const file = path.join(OUT, p.file);
    await page.screenshot({ path: file, fullPage: true, animations: "disabled", clip: { x: 0, y: 0, width: MAIN.capture.width, height: info.h } });

    // Header sticky (tetap di atas saat menggulir): tangkap sendiri, isi halaman disembunyikan (latar putih), untuk ditumpuk di jendela saat halaman menggulir
    {
      const H = MAIN.targets.headerHeight;
      await page.evaluate(() => window.scrollTo({ top: 800, behavior: "instant" }));
      await page.waitForTimeout(700);
      const ok = await page.evaluate(() => {
        const hdr = document.querySelector(".elementor-location-header");
        if (!hdr) return false;
        document.documentElement.style.background = "#fff";
        document.body.style.background = "#fff";
        for (const el of document.body.querySelectorAll<HTMLElement>("*")) if (!hdr.contains(el) && !el.contains(hdr)) el.style.visibility = "hidden";
        return true;
      });
      if (ok) {
        const hf = `header-${p.id}.png`;
        await page.screenshot({ path: path.join(OUT, hf), clip: { x: 0, y: 0, width: MAIN.capture.width, height: H } });
        navManifest[`header-${p.id}`] = { file: hf, x: 0, y: 0, w: MAIN.capture.width, h: H };
      } else notes.push("header sticky tidak ditemukan");
    }

    // ukuran piksel PNG dari header (IHDR)
    const buf = readFileSync(file);
    const pxWidth = buf.readUInt32BE(16);
    const pxHeight = buf.readUInt32BE(20);
    if (pxHeight < info.h * MAIN.capture.deviceScaleFactor - 2) notes.push(`tinggi tangkapan (${pxHeight}px) lebih pendek dari halaman (${info.h * MAIN.capture.deviceScaleFactor}px): kemungkinan terpotong batas Chromium`);
    if (!info.lang.toLowerCase().startsWith("en")) notes.push(`atribut lang halaman = "${info.lang}" (bukan Inggris)`);
    if (info.w > MAIN.capture.width + 2) notes.push(`halaman lebih lebar (${info.w}px) dari viewport: tangkapan dipotong ke ${MAIN.capture.width}px`);

    reports.push({ id: p.id, url, file: p.file, lang: info.lang, cssWidth: info.w, cssHeight: info.h, pxWidth, pxHeight, bytes: statSync(file).size, brokenImages: info.broken, hidden, notes });
    console.log(`${p.id.padEnd(12)} ${pxWidth}x${pxHeight}px  ${(statSync(file).size / 1e6).toFixed(1)} MB  lang=${info.lang}  gambar rusak=${info.broken.length}${notes.length ? "  CATATAN: " + notes.join("; ") : ""}`);
  } catch (e) {
    console.error(`${p.id}: GAGAL - ${(e as Error).message}`);
    reports.push({ id: p.id, url, file: p.file, lang: "", cssWidth: 0, cssHeight: 0, pxWidth: 0, pxHeight: 0, bytes: 0, brokenImages: [], hidden: 0, notes: [`gagal: ${(e as Error).message}`] });
  } finally {
    await page.close();
  }
}
// --- keadaan menu navbar (hover, dropdown) dari Home, sebagai potongan gambar kecil ---
{
  const page = await context.newPage();
  for (const st of MAIN.capture.navStates) {
    await page.goto(new URL("/", MAIN.siteUrl).toString(), { waitUntil: "networkidle", timeout: 60000 });
    await page.addStyleTag({ content: "html,body{scroll-behavior:auto !important}" });
    await page.mouse.move(100, 700);
    await page.waitForTimeout(500);
    for (const step of st.steps as readonly { move?: readonly number[]; click?: boolean }[]) {
      if (step.move) { await page.mouse.move(step.move[0], step.move[1], { steps: 8 }); await page.waitForTimeout(900); }
      if (step.click) { await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(1000); }
    }
    await page.screenshot({ path: path.join(OUT, st.file), clip: { x: st.x, y: st.y, width: st.w, height: st.h } });
    navManifest[st.id] = { file: st.file, x: st.x, y: st.y, w: st.w, h: st.h };
    console.log(`nav ${st.id.padEnd(14)} ${st.w}x${st.h} css`);
  }
  await page.close();
}
writeFileSync(path.join(OUT, "nav-states.json"), JSON.stringify(navManifest, null, 2) + "\n");
await browser.close();

writeFileSync(path.join(OUT, "capture-report.json"), JSON.stringify({ capturedAt: new Date().toISOString(), site: MAIN.siteUrl, pages: reports }, null, 2) + "\n");
const total = reports.reduce((n, r) => n + r.bytes, 0);
console.log(`\nTotal ukuran: ${(total / 1e6).toFixed(1)} MB (batas masuk git: 30 MB). Laporan: ${path.join(MAIN.capture.outDir, "capture-report.json")}`);
