"use client";

import { useState } from "react";
import { matchesAll, searchTokens } from "@/lib/admin-search";
import { getSupabase } from "@/lib/supabase";
import {
  completeness, COMPLETENESS_LABEL, MAX_FILES_PER_UPLOAD, MAX_UPLOAD_BYTES, STAGES, stageLabel, STAGING_BUCKET, UPLOAD_TYPES,
  type ReviewPhoto, type ReviewProject, type Stage,
} from "@/lib/review/shared";

async function call<R = { project: ReviewProject }>(token: string, body: object): Promise<R> {
  const res = await fetch(`/api/review/${token}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "Gagal. Coba lagi.");
  return data as R;
}
const message = (e: unknown) => (e instanceof Error ? e.message : "Gagal. Coba lagi.");

export function PinForm({ token }: { token: string }) {
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="mx-auto mt-16 max-w-xs space-y-3 rounded-lg border border-line bg-surface p-5"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        try {
          await call(token, { action: "pin", pin });
          window.location.reload();
        } catch (err) {
          setError(message(err));
          setBusy(false);
        }
      }}
    >
      <label className="block text-sm font-semibold">
        Masukkan PIN
        <input type="password" inputMode="numeric" autoFocus required value={pin} onChange={(e) => setPin(e.target.value)}
          className="mt-1 w-full rounded border border-line bg-surface-2 px-3 py-2.5 text-center text-xl tracking-widest" />
      </label>
      {error && <p role="alert" className="rounded bg-danger/15 p-2 text-sm text-danger">{error}</p>}
      <button disabled={busy} className="btn btn-primary w-full disabled:opacity-60">{busy ? "Memeriksa..." : "Buka"}</button>
    </form>
  );
}

const pill = (on: boolean) =>
  `min-h-11 rounded-full border px-4 text-sm font-semibold ${on ? "border-accent bg-accent text-white" : "border-line bg-surface text-muted hover:text-ink"}`;
const BADGE = { none: "bg-danger/15 text-danger", "progress-only": "bg-amber-100 text-amber-800", complete: "bg-ok/15 text-ok" };

function PhotoCard({ photo, onDecide, busy }: { photo: ReviewPhoto; busy: boolean; onDecide: (decision: string, note: string) => void }) {
  const [note, setNote] = useState(photo.note);
  return (
    <li className="overflow-hidden rounded-lg border border-line bg-surface">
      <a href={photo.url} target="_blank" rel="noreferrer" className="relative block aspect-[4/3] bg-surface-2">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={photo.thumb} alt={`Foto ${stageLabel(photo.stage)}`} loading="lazy" className="h-full w-full object-cover" />
        <span className="absolute left-1 top-1 rounded bg-navy/75 px-2 py-0.5 text-xs text-white">{stageLabel(photo.stage)}</span>
      </a>
      <div className="space-y-2 p-2">
        {photo.staged ? (
          <p className="text-xs font-semibold text-amber-800">{photo.status === "rejected" ? "Ditolak admin" : "Menunggu persetujuan admin"}</p>
        ) : photo.locked ? (
          <p className="text-xs font-semibold text-danger">Dicabut oleh admin</p>
        ) : (
          <>
            <p className={`text-xs font-semibold ${photo.status === "approved" ? "text-ok" : "text-danger"}`}>
              {photo.status === "approved" ? "Disetujui" : "Ditolak"}{photo.reviewed ? "" : " (belum Anda review)"}
            </p>
            <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} placeholder="Catatan (opsional)" aria-label="Catatan foto"
              className="w-full rounded border border-line bg-surface-2 px-2 py-1.5 text-sm" />
            <div className="flex gap-2">
              <button type="button" disabled={busy} onClick={() => onDecide("approved", note)} aria-pressed={photo.reviewed && photo.status === "approved"}
                className={`flex-1 ${pill(photo.reviewed && photo.status === "approved")}`}>Setuju</button>
              <button type="button" disabled={busy} onClick={() => onDecide("rejected", note)} aria-pressed={photo.status === "rejected"}
                className={`flex-1 ${pill(photo.status === "rejected")}`}>Tolak</button>
            </div>
          </>
        )}
      </div>
    </li>
  );
}

function ProjectCard({ token, project: p, autoPublish, onChange }: { token: string; project: ReviewProject; autoPublish: boolean; onChange: (p: ReviewProject) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [progress, setProgress] = useState("");
  const [stage, setStage] = useState<Stage>("final");
  const state = completeness(p.photos);
  const hidden = p.visibility === "hidden";

  const run = async (task: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try {
      await task();
    } catch (e) {
      setError(message(e));
    }
    setBusy(false);
  };
  const act = (body: object) => run(async () => onChange((await call(token, body)).project));

  const upload = (list: FileList | null) => {
    const files = Array.from(list ?? []);
    if (!files.length) return;
    if (files.length > MAX_FILES_PER_UPLOAD) return setError(`Maksimal ${MAX_FILES_PER_UPLOAD} file sekali unggah.`);
    const bad = files.find((f) => !UPLOAD_TYPES.includes(f.type) || f.size > MAX_UPLOAD_BYTES);
    if (bad) return setError(`"${bad.name}" ditolak: hanya JPG, PNG, atau WebP, maksimal 10 MB per file.`);
    run(async () => {
      try {
        for (const [i, file] of files.entries()) {
          setProgress(`Mengunggah ${i + 1} dari ${files.length}...`);
          const { path, signature } = await call<{ path: string; signature: string }>(token, {
            action: "upload-url", projectId: p.id, type: file.type, size: file.size,
          });
          const sent = await getSupabase()!.storage.from(STAGING_BUCKET).uploadToSignedUrl(path, signature, file, { contentType: file.type });
          if (sent.error) throw new Error(`"${file.name}" gagal diunggah. Periksa koneksi lalu coba lagi.`);
          onChange((await call(token, { action: "finalize", projectId: p.id, path, stage })).project);
        }
      } finally {
        setProgress("");
      }
    });
  };

  return (
    <li className="rounded-lg border border-line bg-surface p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-bold leading-snug">{p.name}</h2>
          <p className="text-xs text-muted">{[p.city, p.province].filter(Boolean).join(", ")} · {p.year}</p>
        </div>
        <span className={`rounded-full px-3 py-1 text-xs font-semibold ${BADGE[state]}`}>{COMPLETENESS_LABEL[state]}</span>
      </div>
      {p.description && <p className="mt-2 whitespace-pre-line text-sm text-ink/90">{p.description}</p>}
      {p.draft && <p className="mt-2 text-xs text-amber-800">Proyek ini belum diterbitkan oleh admin, jadi belum tampil di web.</p>}

      <div className="mt-3 flex flex-wrap items-center gap-2" role="group" aria-label={`Tampilan ${p.name}`}>
        <button type="button" disabled={busy} aria-pressed={p.visibility === "visible"} className={pill(p.visibility === "visible")}
          onClick={() => act({ action: "visibility", projectId: p.id, value: "visible" })}>Tampilkan di web</button>
        <button type="button" disabled={busy} aria-pressed={hidden} className={pill(hidden)}
          onClick={() => act({ action: "visibility", projectId: p.id, value: "hidden" })}>Sembunyikan</button>
        <span className="text-xs text-muted">{p.reviewed ? "Sudah direview" : "Belum direview"}</span>
      </div>

      {!hidden && (
        <>
          {p.photos.length > 0 && (
            <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
              {p.photos.map((f) => (
                <PhotoCard key={f.id} photo={f} busy={busy} onDecide={(decision, note) => act({ action: "decide", photoId: f.id, decision, note })} />
              ))}
            </ul>
          )}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <label className="text-sm">
              Jenis foto{" "}
              <select value={stage} onChange={(e) => setStage(e.target.value as Stage)} className="min-h-11 rounded border border-line bg-surface-2 px-2">
                {STAGES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
              </select>
            </label>
            <label className={`btn btn-outline cursor-pointer focus-within:ring-2 focus-within:ring-accent ${busy ? "pointer-events-none opacity-50" : ""}`}>
              + Unggah foto
              <input type="file" accept={UPLOAD_TYPES.join(",")} multiple disabled={busy} className="sr-only"
                onChange={(e) => { upload(e.target.files); e.target.value = ""; }} />
            </label>
            <span className="text-xs text-muted">
              JPG/PNG/WebP, maks 10 MB, {MAX_FILES_PER_UPLOAD} file. {autoPublish ? "Langsung tayang." : "Tayang setelah disetujui admin."}
            </span>
          </div>
        </>
      )}
      {progress && <p role="status" className="mt-2 text-sm text-muted">{progress}</p>}
      {error && <p role="alert" className="mt-2 rounded bg-danger/15 p-2 text-sm text-danger">{error}</p>}
    </li>
  );
}

const FILTERS = [
  { id: "all", label: "Semua" },
  { id: "lacking", label: "Kurang foto" },
  { id: "unreviewed", label: "Belum direview" },
] as const;

export function ReviewApp({ token, initial, autoPublish }: { token: string; initial: ReviewProject[]; autoPublish: boolean }) {
  const [projects, setProjects] = useState(initial);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["id"]>("all");
  // daftar yang cocok dengan filter dikunci per pilihan, supaya kartu tidak hilang saat baru saja direview
  const [kept, setKept] = useState<Set<string>>(new Set());
  const matches = (p: ReviewProject, f: string) =>
    f === "all" || (f === "lacking" ? completeness(p.photos) !== "complete" : !p.reviewed);
  const tokens = searchTokens(query);
  const shown = projects.filter(
    (p) => (matches(p, filter) || kept.has(p.id)) && matchesAll([p.name, p.city, p.province, String(p.year)], tokens),
  );

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-6">
      <h1 className="text-3xl font-bold">Review <span className="text-accent">Foto Proyek</span></h1>
      <p className="mt-1 text-sm text-muted">Pilih proyek yang ditampilkan, setujui atau tolak fotonya, dan unggah foto yang kurang. Tidak ada yang terhapus permanen.</p>
      <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Cari nama, kota, provinsi, atau tahun..." aria-label="Cari proyek"
        className="mt-4 w-full rounded border border-line bg-surface px-3 py-2.5 text-base" />
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {FILTERS.map((f) => (
          <button key={f.id} type="button" aria-pressed={filter === f.id} className={pill(filter === f.id)}
            onClick={() => { setFilter(f.id); setKept(new Set()); }}>
            {f.label} ({projects.filter((p) => matches(p, f.id)).length})
          </button>
        ))}
        <span role="status" className="ml-auto text-sm text-muted">{shown.length} dari {projects.length} proyek</span>
      </div>
      {shown.length === 0 && <p className="mt-4 rounded border border-dashed border-line p-8 text-center text-muted">Tidak ada proyek yang cocok</p>}
      <ul className="mt-4 space-y-3">
        {shown.map((p) => (
          <ProjectCard key={p.id} token={token} project={p} autoPublish={autoPublish}
            onChange={(next) => {
              setKept((k) => new Set(k).add(next.id));
              setProjects((all) => all.map((x) => (x.id === next.id ? next : x)));
            }} />
        ))}
      </ul>
    </div>
  );
}
