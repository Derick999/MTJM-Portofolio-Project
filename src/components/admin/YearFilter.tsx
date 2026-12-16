"use client";

import { useEffect, useRef } from "react";

interface Props {
  /** Tahun yang ada di data, terbaru dulu, beserta jumlah proyeknya. */
  options: { year: number; count: number }[];
  total: number;
  selected: number[];
  onChange: (years: number[]) => void;
}

/** Dropdown tahun yang bisa memilih lebih dari satu. */
export function YearFilter({ options, total, selected, onChange }: Props) {
  const box = useRef<HTMLDetailsElement>(null);

  // Tutup saat klik di luar.
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) box.current.open = false;
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, []);

  const toggle = (year: number) =>
    onChange(selected.includes(year) ? selected.filter((y) => y !== year) : [...selected, year].sort((a, b) => b - a));
  const summary = !selected.length ? "Semua tahun" : selected.length > 3 ? `${selected.length} dipilih` : selected.join(", ");

  return (
    <details
      ref={box}
      className="relative"
      onKeyDown={(e) => {
        if (e.key !== "Escape" || !box.current?.open) return;
        box.current.open = false;
        box.current.querySelector("summary")?.focus();
      }}
    >
      <summary className={`cursor-pointer rounded border bg-surface px-3 py-1.5 text-sm ${selected.length ? "border-accent font-semibold text-accent" : "border-line"}`}>
        Tahun: {summary}
      </summary>
      <div role="group" aria-label="Pilih tahun" className="absolute left-0 z-20 mt-1 max-h-72 w-52 overflow-y-auto rounded-lg border border-line bg-surface p-1 shadow-lg">
        <button type="button" onClick={() => onChange([])} aria-pressed={!selected.length}
          className={`block w-full rounded px-3 py-2 text-left text-sm hover:bg-surface-2 ${selected.length ? "" : "font-semibold"}`}>
          Semua tahun ({total})
        </button>
        {options.map(({ year, count }) => (
          <label key={year} className="flex cursor-pointer items-center gap-2 rounded px-3 py-2 text-sm hover:bg-surface-2">
            <input type="checkbox" className="h-4 w-4" checked={selected.includes(year)} onChange={() => toggle(year)} />
            {year} ({count})
          </label>
        ))}
      </div>
    </details>
  );
}
