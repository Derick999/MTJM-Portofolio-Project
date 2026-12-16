// Pemrosesan foto di server (sharp). Rotasi EXIF diterapkan dulu; metadata EXIF/GPS tidak ikut disimpan.
import sharp from "sharp";

const FULL = 2000;
const THUMB = 600;
const MAX_PIXELS = 60_000_000;

const webp = (input: Buffer, side: number) =>
  sharp(input, { limitInputPixels: MAX_PIXELS })
    .rotate()
    .resize({ width: side, height: side, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 80 })
    .toBuffer();

/** null bila bukan JPG/PNG/WebP yang sah (isi file diperiksa, bukan hanya ekstensi). */
export async function processPhoto(input: Buffer): Promise<{ full: Buffer; thumb: Buffer } | null> {
  try {
    const { format } = await sharp(input, { limitInputPixels: MAX_PIXELS }).metadata();
    if (format !== "jpeg" && format !== "png" && format !== "webp") return null;
    const full = await webp(input, FULL);
    return { full, thumb: await webp(full, THUMB) };
  } catch {
    return null;
  }
}
