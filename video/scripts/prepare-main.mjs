// Menyiapkan tangkapan layar web utama untuk render: assets/main-site/*.png (hasil `npm run capture:main`, 2x) dikecilkan ke
// lebar 1920 px (JPEG) di public/main-site-build/, dan ukurannya ditulis ke src/mainSiteManifest.json (dipakai composition MainSite).
// Dijalankan otomatis oleh npm run studio:main / render:main / preview:main.
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(path.join(root, "..", "package.json"));
const sharp = require("sharp");

const src = path.join(root, "assets/main-site");
const out = path.join(root, "public/main-site-build");
const WIDTH = 1920;
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

const pages = {};
for (const f of fs.existsSync(src) ? fs.readdirSync(src).filter((n) => n.endsWith(".png") && !n.startsWith("nav-") && !n.startsWith("header-")) : []) {
  const id = f.replace(/\.png$/, "");
  const info = await sharp(path.join(src, f)).resize({ width: WIDTH, withoutEnlargement: true }).jpeg({ quality: 92, mozjpeg: true }).toFile(path.join(out, `${id}.jpg`));
  pages[id] = { file: `/main-site-build/${id}.jpg`, width: info.width, height: info.height };
}
// potongan keadaan menu navbar (nav-states.json dari capture-main.ts), dipakai apa adanya (PNG 2x)
const navFile = path.join(src, "nav-states.json");
const nav = fs.existsSync(navFile) ? JSON.parse(fs.readFileSync(navFile, "utf8")) : {};
for (const [id, n] of Object.entries(nav)) {
  fs.copyFileSync(path.join(src, n.file), path.join(out, n.file));
  nav[id] = { ...n, file: `/main-site-build/${n.file}` };
}
// posisi elemen hasil ukur DOM (menu, dropdown, tombol, bagian Home, footer) dari capture-main.ts
const targetsFile = path.join(src, "targets.json");
if (!fs.existsSync(targetsFile)) throw new Error("assets/main-site/targets.json tidak ada: jalankan npm run capture:main");
const targets = JSON.parse(fs.readFileSync(targetsFile, "utf8"));
fs.writeFileSync(path.join(root, "src/mainSiteManifest.json"), JSON.stringify({ pages, nav, targets }, null, 2) + String.fromCharCode(10));
const ids = Object.keys(pages);
console.log(ids.length ? `Web utama: ${ids.length} halaman diproses (${ids.map((i) => `${i} ${pages[i].width}x${pages[i].height}`).join(", ")})` : "Web utama: tidak ada tangkapan (jalankan npm run capture:main)");
