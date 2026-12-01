// Label lingkup pekerjaan untuk membedakan proyek yang namanya kembar (lihat getDisplayTitle() di src/lib/display-title.ts).
// Dicocokkan ke kolom `scope`. URUTAN = PRIORITAS: bila scope memuat beberapa kata kunci, baris paling atas yang dipakai.
// Pekerjaan utama (relokasi, pemasangan, pembongkaran) ada di atas; "Dismantle & Install" menjadi "Pemasangan".
// Ubah, tambah, atau pindahkan baris sesuka hati. Pola = regex tanpa membedakan huruf besar/kecil.
export const SCOPE_LABELS: { label: string; pattern: RegExp }[] = [
  { label: "Relokasi", pattern: /\brelocat(e|ed|ing|ion)\b/i },
  { label: "Pemasangan", pattern: /\b(install(ed|ing|ation)?|instalation|erection)\b/i },
  { label: "Pembongkaran", pattern: /\bdismantl(e|ed|ing)\b/i },
  { label: "Jacking & Rolling", pattern: /\b(jacking|rolling|skidding)\b/i },
  { label: "Struktur Baja", pattern: /\bsteel\s+structures?\b/i },
  { label: "Reservoir", pattern: /\b(reservoir|reservoar)\b/i },
  { label: "Perbaikan", pattern: /\b(maintenance|repair(s|ing)?)\b/i },
  { label: "Perpipaan", pattern: /\bpiping\b/i },
  { label: "Elektrikal", pattern: /\belectrical\b/i },
  { label: "Mekanikal", pattern: /\bmechanical\b/i },
  { label: "Sipil", pattern: /\bcivil\b/i },
];

/** Label untuk teks scope; string kosong bila tidak ada kata kunci yang cocok. */
export const scopeLabel = (scope: string | null | undefined): string => SCOPE_LABELS.find((s) => s.pattern.test(scope ?? ""))?.label ?? "";
