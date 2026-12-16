import imageCompression from "browser-image-compression";

export const MIN_PHOTOS = 1;
export const MAX_PHOTOS = 20; // termasuk unggahan pemilik yang disetujui
export const MAX_ORIGINAL_BYTES = 10 * 1024 * 1024;
const FULL_SIDE = 2000;
const THUMB_SIDE = 600;

/** Cek file asli. Mengembalikan pesan error ramah, atau null jika lolos. */
export function checkOriginal(file: File): string | null {
  if (!file.type.startsWith("image/")) return `"${file.name}" bukan gambar. Pilih file foto (JPG, PNG, atau WebP).`;
  if (file.size > MAX_ORIGINAL_BYTES) {
    return `"${file.name}" terlalu besar (${(file.size / 1048576).toFixed(1)} MB). Maksimal 10 MB per foto.`;
  }
  return null;
}

/**
 * Kompres di browser: WebP kualitas 80, sisi terpanjang maks 2000 px (tidak diperbesar), plus thumbnail 600 px.
 * Rotasi EXIF diterapkan dan metadata (termasuk GPS) hilang karena gambar digambar ulang. Batas 0,95 MB aman untuk bucket.
 */
export async function compressPhoto(file: File): Promise<{ full: File; thumb: File }> {
  const name = file.name.replace(/\.[^.]+$/, "");
  const make = async (side: number, suffix: string) => {
    const out = await imageCompression(file, { maxWidthOrHeight: side, fileType: "image/webp", initialQuality: 0.8, maxSizeMB: 0.95, useWebWorker: true });
    return new File([out], `${name}${suffix}.webp`, { type: "image/webp" });
  };
  return { full: await make(FULL_SIDE, ""), thumb: await make(THUMB_SIDE, "_thumb") };
}
