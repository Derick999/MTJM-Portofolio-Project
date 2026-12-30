"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AdminGate } from "@/components/admin/AdminGate";
import { GROUPS, type GroupInfo } from "@/config/services";
import { removeStorageFiles, uploadPhoto } from "@/lib/admin";
import { adminListHref } from "@/lib/admin-list-url";
import { matchesAll, searchTokens } from "@/lib/admin-search";
import { resolveCover, type CoverRow } from "@/lib/covers";
import { translator } from "@/i18n";
import { realPhotos, thumbUrl } from "@/lib/display";
import { getDisplayTitle } from "@/lib/display-title";
import { matchesService } from "@/lib/filters";
import { checkOriginal, compressPhoto } from "@/lib/photos";
import { fetchProjects } from "@/lib/projects";
import { UPLOAD_TYPES } from "@/lib/review/shared";
import { getSupabase } from "@/lib/supabase";
import type { Project } from "@/lib/types";

const POSITIONS_Y = [["top", "atas"], ["center", "tengah"], ["bottom", "bawah"]] as const;
const POSITIONS_X = [["left", "kiri"], ["center", "tengah"], ["right", "kanan"]] as const;
const t = translator("id");
const groupName = (g: GroupInfo) => t(`group.${g.slug}.label`);
const message = (e: unknown) => (e instanceof Error ? e.message : "Gagal. Coba lagi.");

function Picker({ group, projects, onPick }: { group: GroupInfo; projects: Project[]; onPick: (url: string) => void }) {
  const [query, setQuery] = useState("");
  const [onlyGroup, setOnlyGroup] = useState(true);
  const tokens = searchTokens(query);
  const shown = projects.filter(
    (p) => realPhotos(p).length > 0 && (!onlyGroup || matchesService(p, group.slug)) && matchesAll([p.name, p.city, p.province, String(p.year)], tokens),
  );
  return (
    <div className="mt-3 rounded-lg border border-line bg-surface-2 p-3">
      <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Cari proyek..." aria-label={`Cari foto untuk ${groupName(group)}`}
        className="w-full rounded border border-line bg-surface px-3 py-2 text-base" />
      <label className="mt-2 flex items-center gap-2 text-sm">
        <input type="checkbox" checked={onlyGroup} onChange={(e) => setOnlyGroup(e.target.checked)} /> Hanya proyek {groupName(group)}
      </label>
      <ul className="mt-2 max-h-80 space-y-3 overflow-y-auto">
        {shown.map((p) => (
          <li key={p.id}>
            <p className="text-xs font-semibold">{getDisplayTitle(p, projects, "id")} ({p.year})</p>
            <div className="mt-1 flex flex-wrap gap-2">
              {realPhotos(p).map((url, i) => (
                <button key={url} type="button" onClick={() => onPick(url)} aria-label={`Pakai foto ${i + 1} dari ${p.name}`}
                  className="h-16 w-24 overflow-hidden rounded border-2 border-transparent hover:border-accent focus-visible:border-accent">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={thumbUrl(p, url)} alt="" loading="lazy" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          </li>
        ))}
        {shown.length === 0 && <li className="p-4 text-center text-sm text-muted">Tidak ada proyek berfoto yang cocok.</li>}
      </ul>
    </div>
  );
}

function CoverRowEditor({ group, row, projects, disabled, onSaved }: {
  group: GroupInfo;
  row: CoverRow | undefined;
  projects: Project[];
  disabled: boolean;
  onSaved: (group: string, row: CoverRow | undefined) => void;
}) {
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [label, setLabel] = useState(row?.label ?? "");
  const file = useRef<HTMLInputElement>(null);
  const cover = resolveCover(group.slug, row, projects);
  const stale = row && !cover?.chosen;
  const off = disabled || Boolean(busy);

  /** Simpan pilihan (undefined = kembali otomatis), lalu buang gambar unggahan lama yang tidak dipakai lagi. */
  const save = async (next: CoverRow | undefined) => {
    setBusy("Menyimpan...");
    setError("");
    try {
      const table = getSupabase()!.from("service_covers");
      const { error: failed } = next
        ? await table.upsert({ ...next, updated_at: new Date().toISOString() })
        : await table.delete().eq("group_slug", group.slug);
      if (failed) throw new Error("Cover gagal disimpan.");
      if (row?.source === "upload" && row.url !== next?.url) await removeStorageFiles([row.url]).catch(() => {});
      onSaved(group.slug, next);
      setLabel(next?.label ?? "");
      setPicking(false);
    } catch (e) {
      setError(message(e));
      throw e;
    } finally {
      setBusy("");
    }
  };
  const base = { group_slug: group.slug, pos_x: "center", pos_y: "center", label: "" } as const;

  const upload = async (picked: File | undefined) => {
    if (file.current) file.current.value = "";
    if (!picked) return;
    const bad = checkOriginal(picked);
    if (bad) return setError(bad);
    setError("");
    let url = "";
    try {
      setBusy("Mengompres...");
      const photo = await compressPhoto(picked);
      setBusy("Mengunggah...");
      ({ url } = await uploadPhoto(photo, "covers", (n) => setBusy(`Mengunggah ${n}%`)));
      await save({ ...base, source: "upload", url });
    } catch (e) {
      if (url) await removeStorageFiles([url]).catch(() => {});
      setError(message(e));
      setBusy("");
    }
  };

  return (
    <li className="rounded-lg border border-line bg-surface p-4">
      <h2 className="flex items-center gap-2 text-lg font-bold">
        <span className="h-3 w-3 rounded-full" style={{ background: group.color }} aria-hidden />
        {groupName(group)}
      </h2>
      <div className="mt-2 grid gap-3 sm:grid-cols-[minmax(0,18rem)_minmax(0,1fr)]">
        <div>
          <div className="relative aspect-video overflow-hidden rounded-lg bg-surface-2">
            {cover ? (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={cover.url} alt={`Cover ${groupName(group)} sekarang`} className="absolute inset-0 h-full w-full object-cover" style={{ objectPosition: cover.position }} />
                {(cover.project || cover.label) && (
                  <span className="absolute bottom-2 left-2 right-2 w-fit rounded-2xl bg-navy/75 px-3 py-1 text-xs font-medium text-white">
                    {cover.project ? getDisplayTitle(cover.project, projects, "id") : cover.label}
                  </span>
                )}
              </>
            ) : (
              <p className="grid h-full place-items-center p-3 text-center text-xs text-muted">Belum ada foto proyek: beranda memakai gambar atau warna bawaan.</p>
            )}
          </div>
          <p className="mt-1 text-xs text-muted">
            {stale ? "Foto pilihan sudah tidak tayang, jadi dipakai otomatis." : !row ? "Otomatis: foto proyek terbaru." : row.source === "upload" ? "Gambar unggahan." : "Foto proyek pilihan."}
          </p>
        </div>

        <div className="space-y-3 text-sm">
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={off} aria-expanded={picking} onClick={() => setPicking(!picking)} className="btn btn-outline disabled:opacity-50">Pilih dari foto proyek</button>
            <button type="button" disabled={off} onClick={() => file.current?.click()} className="btn btn-outline disabled:opacity-50">Upload gambar</button>
            {row && <button type="button" disabled={off} onClick={() => void save(undefined).catch(() => {})} className="btn btn-outline disabled:opacity-50">Kembali ke otomatis</button>}
            <input ref={file} type="file" accept={UPLOAD_TYPES.join(",")} className="sr-only" tabIndex={-1} aria-label={`Upload cover ${groupName(group)}`}
              onChange={(e) => void upload(e.target.files?.[0])} />
          </div>

          {row && cover?.chosen && (
            <fieldset disabled={off}>
              <legend className="font-semibold">Posisi crop</legend>
              <div className="mt-1 grid w-fit grid-cols-3 gap-1">
                {POSITIONS_Y.map(([y, yText]) => POSITIONS_X.map(([x, xText]) => {
                  const on = row.pos_x === x && row.pos_y === y;
                  return (
                    <button key={`${x}-${y}`} type="button" aria-pressed={on} aria-label={`Posisi ${yText} ${xText}`} title={`${yText} ${xText}`}
                      onClick={() => void save({ ...row, pos_x: x, pos_y: y }).catch(() => {})}
                      className={`h-9 w-11 rounded border ${on ? "border-accent bg-accent" : "border-line bg-surface-2 hover:border-accent"}`} />
                  );
                }))}
              </div>
            </fieldset>
          )}

          {row?.source === "upload" && (
            <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); void save({ ...row, label: label.trim() }).catch(() => {}); }}>
              <label className="min-w-0 flex-1">
                Label di pojok (boleh kosong)
                <input value={label} onChange={(e) => setLabel(e.target.value)} maxLength={120} className="mt-1 w-full rounded border border-line bg-surface-2 px-3 py-2 text-base" />
              </label>
              <button disabled={off || label.trim() === row.label} className="btn btn-primary disabled:opacity-50">Simpan label</button>
            </form>
          )}

          {busy && <p role="status" className="text-muted">{busy}</p>}
          {error && <p role="alert" className="rounded bg-danger/15 p-2 text-danger">{error}</p>}
        </div>
      </div>
      {picking && <Picker group={group} projects={projects} onPick={(url) => void save({ ...base, source: "project", url }).catch(() => {})} />}
    </li>
  );
}

function CoverAdmin() {
  const [data, setData] = useState<{ projects: Project[]; rows: CoverRow[]; ready: boolean } | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const [all, covers] = await Promise.all([fetchProjects(), getSupabase()!.from("service_covers").select("*")]);
      // sama dengan yang tayang publik, supaya preview cocok dengan beranda
      const projects = all.filter((p) => p.status_data === "published" && p.owner_visibility !== "hidden");
      setData({ projects, rows: (covers.data ?? []) as CoverRow[], ready: !covers.error });
    } catch {
      setError("Data gagal dimuat.");
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-bold">Cover <span className="text-accent">Layanan</span></h1>
        <Link href={adminListHref()} className="text-sm text-muted hover:text-ink">&larr; Kembali ke daftar</Link>
      </div>
      <p className="mt-1 text-sm text-muted">Gambar di kartu &quot;Layanan Kami&quot; di beranda. Perubahan langsung tersimpan.</p>
      {error && <p role="alert" className="mt-4 rounded bg-danger/15 p-3 text-sm text-danger">{error}</p>}
      {data && !data.ready && (
        <p role="alert" className="mt-4 rounded bg-danger/15 p-3 text-sm text-danger">
          Tabel cover belum bisa dibaca. Jalankan <code>supabase/migrations/007_service_covers.sql</code> di Supabase, lalu muat ulang halaman ini.
        </p>
      )}
      {!data && !error && <div className="skeleton mt-4 h-40 rounded-lg" />}
      {data && (
        <ul className="mt-4 space-y-4">
          {GROUPS.map((g) => (
            <CoverRowEditor key={g.slug} group={g} row={data.rows.find((r) => r.group_slug === g.slug)} projects={data.projects} disabled={!data.ready}
              onSaved={(slug, row) => setData((d) => d && { ...d, rows: [...d.rows.filter((r) => r.group_slug !== slug), ...(row ? [row] : [])] })} />
          ))}
        </ul>
      )}
    </div>
  );
}

export default function AdminCoverPage() {
  return <AdminGate>{() => <CoverAdmin />}</AdminGate>;
}
