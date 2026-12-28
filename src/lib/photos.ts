import { MAX_UPLOAD_BYTES, UPLOAD_TYPES } from "./review/shared";

export const MIN_PHOTOS = 1;
export const MAX_PHOTOS = 20; // termasuk unggahan pemilik yang disetujui
const MAX_OUTPUT_BYTES = 950 * 1024; // bucket membatasi 1 MB sebelum migrasi 006
const FULL_SIDE = 2000;
const THUMB_SIDE = 600;

/** Cek file asli. Mengembalikan pesan error ramah, atau null jika lolos. */
export function checkOriginal(file: File): string | null {
  if (/\.(heic|heif)$/i.test(file.name) || /hei[cf]/i.test(file.type)) return `"${file.name}" berformat HEIC yang belum didukung. Ubah dulu ke JPG.`;
  if (file.type.startsWith("video/")) return `"${file.name}" adalah video. Hanya foto JPG, PNG, atau WebP.`;
  if (!UPLOAD_TYPES.includes(file.type)) return `"${file.name}" bukan foto JPG, PNG, atau WebP.`;
  if (file.size > MAX_UPLOAD_BYTES) return `"${file.name}" terlalu besar (${formatBytes(file.size)}). Maksimal 10 MB per foto.`;
  return null;
}

export function formatBytes(n: number): string {
  return n >= 1048576 ? `${(n / 1048576).toLocaleString("id-ID", { maximumFractionDigits: 1 })} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;
}

/** Gambar ulang ke ukuran maksimal `side` (tidak diperbesar). WebP; JPEG bila browser tidak bisa membuat WebP. */
async function encode(image: ImageBitmap, side: number, name: string): Promise<File> {
  const scale = Math.min(1, side / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  const toBlob = (type: string, quality: number) => new Promise<Blob | null>((done) => canvas.toBlob(done, type, quality));
  let type = "image/webp";
  let blob = await toBlob(type, 0.8);
  if (blob?.type !== type) {
    type = "image/jpeg";
    ctx.globalCompositeOperation = "destination-over"; // JPEG tanpa transparansi: latar putih
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    blob = await toBlob(type, 0.8);
  }
  // turunkan kualitas hanya bila masih terlalu besar untuk bucket
  for (let q = 0.7; blob && blob.size > MAX_OUTPUT_BYTES && q > 0.25; q -= 0.1) blob = await toBlob(type, q);
  canvas.width = canvas.height = 0;
  if (!blob) throw new Error("Foto gagal dikompres.");
  return new File([blob], `${name}.${type === "image/webp" ? "webp" : "jpg"}`, { type });
}

/**
 * Kompres di browser: kualitas 80, sisi terpanjang maks 2000 px, plus thumbnail 600 px.
 * Rotasi EXIF diterapkan dan metadata (termasuk GPS) hilang karena gambar digambar ulang.
 */
export async function compressPhoto(file: File): Promise<{ full: File; thumb: File }> {
  const name = file.name.replace(/\.[^.]+$/, "");
  const image = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => {
    throw new Error("File rusak atau bukan foto yang sah.");
  });
  try {
    return { full: await encode(image, FULL_SIDE, name), thumb: await encode(image, THUMB_SIDE, `${name}_thumb`) };
  } finally {
    image.close();
  }
}
