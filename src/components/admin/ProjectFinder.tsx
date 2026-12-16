"use client";

import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { GROUPS, SERVICES, isService } from "@/config/services";
import { translator } from "@/i18n";
import { matchRanges, matchesAll, searchTokens } from "@/lib/admin-search";
import { readYears, writeYears } from "@/lib/admin-list-url";
import { placeLabel, realPhotos } from "@/lib/display";
import type { Project } from "@/lib/types";
import { YearFilter } from "./YearFilter";

const t = translator("id"); // halaman admin selalu bahasa Indonesia
const DEBOUNCE_MS = 200;

const PHOTO_FILTERS = [
  { id: "all", label: "Semua" },
  { id: "none", label: "Belum ada foto" },
  { id: "some", label: "Sudah ada foto" },
] as const;
type PhotoFilter = (typeof PHOTO_FILTERS)[number]["id"];

/** Teks per proyek yang dicari. */
function describe(p: Project) {
  const slugs = p.services.filter(isService);
  const services = slugs.map((s) => t(`service.${s}.label`));
  const groups = SERVICES.filter((s) => slugs.includes(s.slug)).map((s) => t(`group.${GROUPS.find((g) => g.slug === s.group)!.slug}.label`));
  const clients = [...new Set([p.owner, p.customer, p.client].filter(Boolean))];
  const primary = isService(p.services[0]) ? t(`service.${p.services[0]}.label`) : "Layanan belum dipilih";
  const place = placeLabel(p);
  // Kolom yang tidak tampil di baris; ditampilkan hanya bila cocok dengan pencarian.
  const hidden = [...new Set([...clients.slice(1), ...services.filter((s) => s !== primary), ...groups.filter((g) => g !== primary)])];
  return {
    p,
    primary,
    place,
    client: clients[0] ?? "",
    hidden,
    photos: realPhotos(p).length,
    fields: [p.name, p.city, p.province, String(p.year), ...clients, ...services, ...groups],
  };
}

function Highlight({ text, tokens }: { text: string; tokens: string[] }) {
  const ranges = matchRanges(text, tokens);
  if (!ranges.length) return text;
  return (
    <>
      {ranges.map(([start, end], i) => (
        <Fragment key={start}>
          {text.slice(i ? ranges[i - 1][1] : 0, start)}
          <mark className="rounded-sm bg-accent-2/40 text-inherit">{text.slice(start, end)}</mark>
        </Fragment>
      ))}
      {text.slice(ranges[ranges.length - 1][1])}
    </>
  );
}

interface Props {
  projects: Project[];
  onDelete: (p: Project) => void;
  /** true saat dialog terbuka: pintasan "/" dimatikan. */
  paused: boolean;
}

export function ProjectFinder({ projects, onDelete, paused }: Props) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [applied, setApplied] = useState(""); // query setelah debounce
  const [photoFilter, setPhotoFilter] = useState<PhotoFilter>("all");
  const [years, setYears] = useState<number[]>(readYears); // komponen ini hanya dirender di klien
  /** Proyek yang disorot keyboard. Disimpan per id supaya tidak hilang saat pencarian diubah. */
  const [activeId, setActiveId] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => setApplied(query), DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => writeYears(years), [years]);

  useEffect(() => {
    if (paused) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey) return;
      const el = e.target as HTMLElement;
      if (el.closest("input, textarea, select, [contenteditable='true']")) return;
      e.preventDefault();
      input.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [paused]);

  // Terbaru dulu, lalu nama.
  const rows = useMemo(
    () => projects.map(describe).sort((a, b) => b.p.year - a.p.year || a.p.name.localeCompare(b.p.name, "id", { numeric: true })),
    [projects],
  );
  // Tahun yang dipilih tetap ditampilkan walau proyeknya sudah habis, supaya bisa dilepas.
  const yearOptions = [...new Set([...rows.map((r) => r.p.year), ...years])]
    .sort((a, b) => b - a)
    .map((year) => ({ year, count: rows.filter((r) => r.p.year === year).length }));
  const filtered = Boolean(query || years.length || photoFilter !== "all");
  const search = (q: string) => {
    const tokens = searchTokens(q);
    return rows.filter((r) => (!years.length || years.includes(r.p.year)) && (photoFilter === "all" || (photoFilter === "none") === (r.photos === 0)) && matchesAll(r.fields, tokens));
  };
  const tokens = searchTokens(applied);
  const results = search(applied);
  const found = results.findIndex((r) => r.p.id === activeId);
  const active = found >= 0 ? found : tokens.length && results.length ? 0 : -1;
  const activeRow = active >= 0 ? results[active] : null;

  const clear = () => {
    setQuery("");
    setApplied("");
    input.current?.focus();
  };

  const reset = () => {
    setYears([]);
    setPhotoFilter("all");
    clear();
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === "Escape") {
      e.preventDefault();
      clear();
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      // Panah bisa ditekan sebelum debounce selesai: terapkan dulu teks yang sedang diketik.
      const list = query === applied ? results : search(query);
      setApplied(query);
      if (!list.length) return;
      const step = e.key === "ArrowDown" ? 1 : -1;
      const at = list.findIndex((r) => r.p.id === activeId);
      // Tanpa sorotan sebelumnya, saat mencari hasil pertama sudah dianggap tersorot.
      const from = at >= 0 ? at : searchTokens(query).length ? 0 : -1;
      const next = from < 0 ? 0 : Math.min(Math.max(from + step, 0), list.length - 1);
      const id = list[next].p.id;
      setActiveId(id);
      document.getElementById(`proyek-${id}`)?.scrollIntoView({ block: "nearest" });
    } else if (e.key === "Enter") {
      e.preventDefault();
      // Enter bisa ditekan sebelum debounce selesai: pakai teks yang sedang diketik.
      const target = query === applied ? activeRow : (search(query)[0] ?? null);
      if (target) router.push(`/admin/proyek/${target.p.id}`);
    }
  };

  return (
    <div>
      <div role="search" className="mt-3">
        <label htmlFor="cari-proyek" className="sr-only">Cari proyek</label>
        <div className="relative">
          <input
            ref={input}
            id="cari-proyek"
            type="text"
            inputMode="search"
            autoFocus
            autoComplete="off"
            spellCheck={false}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Cari nama, kota, provinsi, tahun, klien, atau layanan..."
            aria-controls="daftar-proyek"
            aria-describedby="cari-bantuan"
            className="w-full rounded border border-line bg-surface py-2.5 pl-3 pr-12 text-base"
          />
          {query && (
            <button type="button" onClick={clear} aria-label="Hapus pencarian" className="absolute inset-y-0 right-0 min-w-11 text-xl text-muted hover:text-ink">
              &times;
            </button>
          )}
        </div>
        <p id="cari-bantuan" className="mt-1 text-xs text-muted">Tekan / untuk mencari, panah atas/bawah lalu Enter untuk membuka, Esc untuk membersihkan.</p>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Saring daftar">
          <YearFilter options={yearOptions} total={rows.length} selected={years} onChange={setYears} />
          {PHOTO_FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              aria-pressed={photoFilter === f.id}
              onClick={() => setPhotoFilter(f.id)}
              className={`rounded-full border px-3 py-1.5 text-sm ${photoFilter === f.id ? "border-accent bg-accent font-semibold text-white" : "border-line bg-surface text-muted hover:text-ink"}`}
            >
              {f.label}
            </button>
          ))}
          <button type="button" onClick={reset} disabled={!filtered} className="px-2 py-1.5 text-sm font-semibold text-accent enabled:hover:underline disabled:opacity-40">
            Reset filter
          </button>
        </div>
        <p role="status" className="text-sm text-muted">{results.length} dari {projects.length} proyek</p>
      </div>
      <p aria-live="polite" className="sr-only">{found >= 0 && activeRow ? `Disorot: ${activeRow.p.name}` : ""}</p>

      {results.length === 0 && (
        <p className="mt-4 rounded border border-dashed border-line p-8 text-center text-muted">Tidak ada proyek yang cocok</p>
      )}
      <ul id="daftar-proyek" className="mt-3 space-y-2">
        {results.map(({ p, primary, place, client, hidden, photos }, i) => {
          const matched = tokens.length ? hidden.filter((h) => matchRanges(h, tokens).length > 0) : [];
          return (
            <li
              key={p.id}
              id={`proyek-${p.id}`}
              aria-current={i === active ? "true" : undefined}
              className={`flex scroll-mb-4 flex-wrap items-center gap-3 rounded-lg border bg-surface p-3 ${i === active ? "border-accent ring-2 ring-accent" : "border-line"}`}
            >
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold"><Highlight text={p.name} tokens={tokens} /></p>
                <p className="text-xs text-muted">
                  <Highlight text={primary} tokens={tokens} />
                  {p.services.length > 1 ? ` +${p.services.length - 1}` : ""} · <Highlight text={String(p.year)} tokens={tokens} /> · <Highlight text={place} tokens={tokens} />
                </p>
                {client && <p className="truncate text-xs text-muted">Klien: <Highlight text={client} tokens={tokens} /></p>}
                {matched.length > 0 && <p className="text-xs text-muted">Juga cocok: <Highlight text={matched.join(" · ")} tokens={tokens} /></p>}
                {p.admin_note && <p className="mt-1 text-xs text-amber-800">Catatan: {p.admin_note}</p>}
              </div>
              <span className={`text-xs font-semibold ${photos ? "text-muted" : "text-danger"}`}>{photos ? `${photos} foto` : "Belum ada foto"}</span>
              <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${p.status_data === "published" ? "bg-ok/15 text-ok" : "bg-amber-100 text-amber-800"}`}>
                {p.status_data === "published" ? "Tampil" : "Draft"}
              </span>
              <Link href={`/admin/proyek/${p.id}`} className="btn btn-outline !px-4 !py-1.5 text-sm">Edit</Link>
              <button onClick={() => onDelete(p)} className="btn !px-4 !py-1.5 border-danger/50 text-sm text-danger hover:bg-danger/10">Hapus</button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
