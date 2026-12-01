// Label lingkup pekerjaan dua bahasa, dicocokkan ke teks lingkup (kolom `scope`). Dipakai untuk:
//   - pembeda judul proyek bernama kembar (getDisplayTitle() di src/lib/display-title.ts): label pertama yang cocok;
//   - deskripsi templat hasil impor (scripts/import-projects.ts): semua label yang cocok.
// URUTAN = PRIORITAS: pekerjaan utama (relokasi, pemasangan, pembongkaran) ada di atas; "Dismantle & Install" -> "Pemasangan".
// Ubah, tambah, atau pindahkan baris sesuka hati. Pola = regex tanpa membedakan huruf besar/kecil.
// File ini tidak boleh mengimpor apa pun (dipakai juga oleh scripts/).
export const SCOPE_LABELS: { id: string; en: string; pattern: RegExp }[] = [
  { id: "Relokasi", en: "Relocation", pattern: /\brelocat(e|ed|ing|ion)\b/i },
  { id: "Pemasangan", en: "Installation", pattern: /\b(install(ed|ing|ation)?|instalation|erection)\b/i },
  { id: "Pembongkaran", en: "Dismantling", pattern: /\bdismantl(e|ed|ing)\b/i },
  { id: "Jacking & Rolling", en: "Jacking & Rolling", pattern: /\b(jacking|rolling|skidding)\b/i },
  { id: "Struktur Baja", en: "Steel Structure", pattern: /\bsteel\s+structures?\b/i },
  { id: "Reservoir", en: "Reservoir", pattern: /\b(reservoir|reservoar)\b/i },
  { id: "Perbaikan", en: "Repair & Maintenance", pattern: /\b(maintenance|repair(s|ing)?)\b/i },
  { id: "Perpipaan", en: "Piping", pattern: /\bpiping\b/i },
  { id: "Elektrikal", en: "Electrical", pattern: /\belectrical\b/i },
  { id: "Mekanikal", en: "Mechanical", pattern: /\bmechanical\b/i },
  { id: "Sipil", en: "Civil", pattern: /\bcivil\b/i },
];

type ScopeLang = "id" | "en";

/** Semua label yang cocok, urut prioritas. */
export const scopeLabels = (scope: string | null | undefined, lang: ScopeLang = "id"): string[] =>
  SCOPE_LABELS.filter((s) => s.pattern.test(scope ?? "")).map((s) => s[lang]);

/** Label utama; string kosong bila tidak ada kata kunci yang cocok. */
export const scopeLabel = (scope: string | null | undefined, lang: ScopeLang = "id"): string => scopeLabels(scope, lang)[0] ?? "";
