// Pencarian daftar proyek di halaman admin (di klien). Tidak peka huruf besar/kecil, aksen, dan tanda baca.

/** Huruf kecil tanpa aksen. `at[i]` = posisi karakter asli dari text[i], dipakai untuk highlight. */
function fold(value: string) {
  let text = "";
  const at: number[] = [];
  for (let i = 0; i < value.length; i++) {
    for (const c of value[i].normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase()) {
      text += c;
      at.push(i);
    }
  }
  return { text, at };
}

/** Kata kunci pencarian. Tanda baca memisahkan kata, kecuali di antara angka ("3,3" menjadi "33"). */
export function searchTokens(query: string): string[] {
  return fold(query)
    .text.replace(/(\d)[.,](?=\d)/g, "$1")
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

// Di dalam teks, tanda baca boleh menyela satu kata ("P.T." cocok dengan "pt", "3,3" dengan "33"); spasi tidak.
const pattern = (token: string) => new RegExp([...token].join("[^\\p{L}\\p{N}\\s]*"), "gu");

/** Rentang [awal, akhir) pada teks asli yang cocok dengan salah satu kata, sudah digabung dan berurutan. */
export function matchRanges(value: string, tokens: string[]): [number, number][] {
  const { text, at } = fold(value);
  const found: [number, number][] = [];
  for (const token of tokens) {
    for (const m of text.matchAll(pattern(token))) found.push([at[m.index], at[m.index + m[0].length - 1] + 1]);
  }
  const merged: [number, number][] = [];
  for (const [start, end] of found.sort((a, b) => a[0] - b[0])) {
    const last = merged[merged.length - 1];
    if (last && start <= last[1]) last[1] = Math.max(last[1], end);
    else merged.push([start, end]);
  }
  return merged;
}

/** Setiap kata harus ada di salah satu kolom (AND antar kata). */
export const matchesAll = (fields: string[], tokens: string[]): boolean =>
  tokens.every((token) => fields.some((f) => matchRanges(f, [token]).length > 0));
