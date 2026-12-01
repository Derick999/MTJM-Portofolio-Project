/**
 * Titik pemasangan terjemahan otomatis deskripsi (Indonesia -> Inggris). BELUM dibangun: selalu null, tanpa panggilan API apa pun.
 *
 * TODO: saat fitur ini dikerjakan, panggil layanan terjemahan dari sisi server (kunci API tidak boleh ada di kode klien), lalu
 * pakai hasilnya saat admin menyimpan (saveProject() di src/lib/admin.ts) HANYA bila description_en kosong.
 */
export async function translateDescription(text: string): Promise<string | null> {
  void text;
  return null;
}
