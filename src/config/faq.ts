// Daftar dan urutan FAQ beranda. Teks tiap butir ada di src/i18n/id.ts dan en.ts: "faq.<id>.q" dan "faq.<id>.a".
// CONTOH: konfirmasi ke MTJM sebelum publikasi. Jangan menambah klaim di luar daftar ini.
// Setiap jawaban diakhiri tautan "Selengkapnya" ke website utama; item `contact: true` juga menautkan halaman Contact.
export const FAQ: { id: "design" | "regions" | "legal" | "subcontract" | "quote" | "all"; contact?: boolean }[] = [
  { id: "design" },
  { id: "regions" },
  { id: "legal" },
  { id: "subcontract" },
  { id: "quote", contact: true },
  { id: "all" },
];
