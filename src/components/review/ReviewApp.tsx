"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { GROUPS } from "@/config/services";
import { translator } from "@/i18n";
import { matchesAll, searchTokens } from "@/lib/admin-search";
import { matchesService } from "@/lib/filters";
import { getSupabase } from "@/lib/supabase";
import {
  CHECK_LABEL, completeness, COMPLETENESS_LABEL, MAX_FILES_PER_UPLOAD, MAX_UPLOAD_BYTES, NOTE_MAX, STAGING_BUCKET, UPLOAD_TYPES,
  type ReviewPhoto, type ReviewProject,
} from "@/lib/review/shared";

async function call<R = { project: ReviewProject }>(token: string, body: object): Promise<R> {
  // batas waktu supaya sambungan yang menggantung tetap berakhir sebagai "gagal"; finalize memproses foto, jadi lebih lama
  const res = await fetch(`/api/review/${token}`, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
    signal: AbortSignal.timeout((body as { action?: string }).action === "finalize" ? 70_000 : 20_000),
  }).catch(() => {
    throw new Error("Koneksi bermasalah. Periksa internet Anda.");
  });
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
const BADGE = { none: "bg-danger/15 text-danger", has: "bg-ok/15 text-ok" };

/** Status simpan sebuah tombol: sedang dikirim, atau gagal beserta "Coba lagi". */
interface Saving {
  busy: boolean;
  error?: string;
  retry: () => void;
}
function SaveStatus({ busy, error, retry }: Saving) {
  if (busy) return <p role="status" className="mt-1 text-xs text-muted">Menyimpan...</p>;
  if (!error) return null;
  return (
    <div role="alert" className="mt-2 rounded border border-danger/50 bg-danger/15 p-2 text-sm text-danger">
      <p><strong>Belum tersimpan.</strong> {error}</p>
      <button type="button" onClick={retry} className="mt-1 min-h-11 w-full rounded-full border border-danger bg-surface px-3 font-semibold">Coba lagi</button>
    </div>
  );
}

function PhotoCard({ photo, onToggle, busy, saving }: { photo: ReviewPhoto; busy: boolean; saving: Saving; onToggle: (value: "hide" | "show") => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const zoom = useRef<HTMLDialogElement>(null);
  const live = photo.status === "approved" && !photo.staged;
  const reason = photo.staged
    ? photo.status === "rejected" ? "Ditolak admin" : "Menunggu persetujuan admin"
    : photo.locked ? "Dicabut oleh admin" : "";
  return (
    <li className="overflow-hidden rounded-lg border border-line bg-surface">
      <button type="button" aria-label="Perbesar foto" onClick={() => zoom.current?.showModal()} className="block aspect-square w-full bg-surface-2">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={photo.thumb} alt="Foto proyek" loading="lazy" className={`h-full w-full object-contain ${live ? "" : "opacity-60"}`} />
      </button>
      <dialog ref={zoom} aria-label="Foto ukuran besar" onClick={() => zoom.current?.close()}
        className="m-auto max-h-none max-w-none bg-transparent p-0 backdrop:bg-black/90">
        <div className="flex h-dvh w-screen flex-col items-center justify-center gap-3 p-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photo.url} alt="Foto proyek ukuran besar" loading="lazy" className="min-h-0 w-full flex-1 object-contain" />
          <button type="button" autoFocus className="min-h-12 rounded-full bg-white px-8 text-base font-bold text-navy">Tutup</button>
        </div>
      </dialog>
      <div className="space-y-2 p-2">
        <p className={`text-xs font-semibold ${live ? "text-ok" : "text-danger"}`}>
          {live ? "Tampil di web" : "Disembunyikan"}
          {reason && <span className="block font-normal text-muted">{reason}</span>}
        </p>
        {!reason && (
          <button type="button" disabled={busy} className={`w-full !px-2 ${pill(false)} ${live ? "!text-danger" : "!text-accent"}`}
            onClick={() => (live ? dialog.current?.showModal() : onToggle("show"))}>
            {live ? "Hapus dari web" : "Tampilkan lagi"}
          </button>
        )}
        <SaveStatus {...saving} />
      </div>
      <dialog ref={dialog} aria-label="Hapus foto dari web" className="m-auto w-[min(20rem,90vw)] rounded-lg border border-line bg-surface p-4 text-ink backdrop:bg-black/60">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={photo.thumb} alt="Foto yang akan dihapus" loading="lazy" className="max-h-[50dvh] w-full rounded bg-surface-2 object-contain" />
        <p className="mt-3 text-center font-semibold">Hapus foto ini dari web?</p>
        <div className="mt-3 flex gap-2">
          <button type="button" autoFocus className={`flex-1 ${pill(false)}`} onClick={() => dialog.current?.close()}>Tidak</button>
          <button type="button" className="min-h-11 flex-1 rounded-full bg-danger px-4 text-sm font-semibold text-white"
            onClick={() => { dialog.current?.close(); onToggle("hide"); }}>Ya, hapus</button>
        </div>
      </dialog>
    </li>
  );
}

/** Simpan otomatis. Teks yang belum terkirim dititipkan di localStorage sampai server menerimanya. */
function ProjectNote({ token, project }: { token: string; project: ReviewProject }) {
  const key = `review-note:${project.id}`;
  const [text, setText] = useState(project.note);
  const [status, setStatus] = useState<"" | "saving" | "saved" | "error">("");
  const [dirty, setDirty] = useState(false);
  const latest = useRef(project.note);
  const saved = useRef(project.note);
  const sending = useRef(false);
  const timer = useRef<number | undefined>(undefined);

  const draft = useCallback((value: string | null) => {
    try {
      if (value === null) window.localStorage.removeItem(key);
      else window.localStorage.setItem(key, value);
    } catch {
      // penyimpanan browser tidak tersedia (mis. mode privat): peringatan tutup halaman tetap berlaku
    }
  }, [key]);

  // satu pengiriman sekaligus; ketikan yang masuk selama mengirim disusulkan setelahnya
  const save = useCallback(async () => {
    window.clearTimeout(timer.current);
    if (sending.current) return;
    sending.current = true;
    while (latest.current !== saved.current) {
      const value = latest.current;
      setStatus("saving");
      try {
        await call(token, { action: "note", projectId: project.id, note: value });
        saved.current = value;
        if (latest.current === value) setStatus("saved");
      } catch {
        setStatus("error");
        sending.current = false;
        return;
      }
    }
    sending.current = false;
    draft(null);
    setDirty(false);
  }, [token, project.id, draft]);

  const change = (value: string) => {
    latest.current = value;
    setText(value);
    setDirty(true);
    setStatus((s) => (s === "saved" ? "" : s));
    draft(value);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(save, 1000);
  };

  // lanjutkan catatan yang belum sempat terkirim pada kunjungan sebelumnya
  useEffect(() => {
    const restore = window.setTimeout(() => {
      let kept: string | null = null;
      try {
        kept = window.localStorage.getItem(key);
      } catch {}
      if (kept === null || kept === saved.current) return;
      latest.current = kept;
      setText(kept);
      setDirty(true);
      save();
    }, 0);
    return () => window.clearTimeout(restore);
  }, [key, save]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    window.addEventListener("online", save);
    return () => {
      window.removeEventListener("beforeunload", warn);
      window.removeEventListener("online", save);
    };
  }, [dirty, save]);

  return (
    <div className="mt-3">
      <label className="block text-sm font-semibold">
        Catatan
        <textarea value={text} maxLength={NOTE_MAX} rows={3} placeholder="Nama proyek salah? Tulis yang benar di sini"
          onChange={(e) => change(e.target.value)} onBlur={save}
          className="mt-1 w-full rounded border border-line bg-surface-2 px-3 py-2 text-base font-normal" />
      </label>
      <p role="status" className={`flex min-h-5 flex-wrap items-center gap-2 text-xs ${status === "error" ? "text-danger" : "text-muted"}`}>
        {status === "saving" && "Menyimpan..."}
        {status === "saved" && "Tersimpan ✓"}
        {status === "error" && (
          <>
            Belum tersimpan
            <button type="button" onClick={save} className="min-h-9 rounded-full border border-danger/50 px-3 font-semibold">Coba lagi</button>
          </>
        )}
      </p>
    </div>
  );
}

function ProjectCard({ token, project: p, autoPublish, shown, onChange }: { token: string; shown: boolean; project: ReviewProject; autoPublish: boolean; onChange: (p: ReviewProject) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [progress, setProgress] = useState("");
  const [preview, setPreview] = useState("");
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
  // tiap tombol langsung disimpan; yang gagal diingat per tombol supaya bisa dicoba lagi
  const [sending, setSending] = useState("");
  const [failed, setFailed] = useState<Record<string, { body: object; error: string }>>({});
  const act = async (key: string, body: object) => {
    setBusy(true);
    setSending(key);
    setFailed((all) => Object.fromEntries(Object.entries(all).filter(([k]) => k !== key)));
    try {
      onChange((await call(token, body)).project);
    } catch (e) {
      setFailed((all) => ({ ...all, [key]: { body, error: message(e) } }));
    }
    setSending("");
    setBusy(false);
  };
  const saving = (key: string): Saving => ({ busy: sending === key, error: failed[key]?.error, retry: () => act(key, failed[key].body) });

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
          setPreview((old) => {
            if (old) URL.revokeObjectURL(old);
            return URL.createObjectURL(file);
          });
          const { path, signature } = await call<{ path: string; signature: string }>(token, {
            action: "upload-url", projectId: p.id, type: file.type, size: file.size,
          });
          const sent = await getSupabase()!.storage.from(STAGING_BUCKET).uploadToSignedUrl(path, signature, file, { contentType: file.type });
          if (sent.error) throw new Error(`"${file.name}" gagal diunggah. Periksa koneksi lalu coba lagi.`);
          onChange((await call(token, { action: "finalize", projectId: p.id, path })).project);
        }
      } finally {
        setProgress("");
        setPreview((old) => {
          if (old) URL.revokeObjectURL(old);
          return "";
        });
      }
    });
  };

  return (
    <li hidden={!shown} className="rounded-lg border border-line bg-surface p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-bold leading-snug">{p.name}</h2>
          <p className="text-xs text-muted">{[p.city, p.province].filter(Boolean).join(", ")} · {p.year}</p>
          {(p.owner || p.customer || p.client) && (
            <p className="text-xs text-muted">{[...new Set([p.owner, p.customer].filter(Boolean))].join(" · ") || p.client}</p>
          )}
        </div>
        <span className={`rounded-full px-3 py-1 text-xs font-semibold ${BADGE[state]}`}>{COMPLETENESS_LABEL[state]}</span>
      </div>
      {p.description && <p className="mt-2 whitespace-pre-line text-sm text-ink/90">{p.description}</p>}
      {p.draft && <p className="mt-2 text-xs text-amber-800">Proyek ini belum diterbitkan oleh admin, jadi belum tampil di web.</p>}
      {hidden && p.photos.length > 0 && <p className="mt-2 text-xs text-amber-800">Proyek ini disembunyikan, jadi tidak satu pun fotonya tampil di web.</p>}

      <div className="mt-3 flex flex-wrap items-center gap-2" role="group" aria-label={`Tampilan ${p.name}`}>
        <button type="button" disabled={busy} aria-pressed={p.visibility === "visible"} className={pill(p.visibility === "visible")}
          onClick={() => act("visibility", { action: "visibility", projectId: p.id, value: "visible" })}>Tampilkan di web</button>
        <button type="button" disabled={busy} aria-pressed={hidden} className={pill(hidden)}
          onClick={() => act("visibility", { action: "visibility", projectId: p.id, value: "hidden" })}>Sembunyikan</button>
      </div>

      <SaveStatus {...saving("visibility")} />

      {p.photos.length > 0 && (
        <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {p.photos.map((f) => (
            <PhotoCard key={f.id} photo={f} busy={busy} saving={saving(f.id)} onToggle={(value) => act(f.id, { action: "photo", photoId: f.id, value })} />
          ))}
        </ul>
      )}
      {!hidden && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <label className={`btn btn-outline cursor-pointer focus-within:ring-2 focus-within:ring-accent ${busy ? "pointer-events-none opacity-50" : ""}`}>
            + Unggah foto
            <input type="file" accept={UPLOAD_TYPES.join(",")} multiple disabled={busy} className="sr-only"
              onChange={(e) => { upload(e.target.files); e.target.value = ""; }} />
          </label>
          <span className="text-xs text-muted">
            JPG/PNG/WebP, maks 10 MB, {MAX_FILES_PER_UPLOAD} file. {autoPublish ? "Langsung tayang." : "Tayang setelah disetujui admin."}
          </span>
        </div>
      )}
      {progress && <p role="status" className="mt-2 text-sm text-muted">{progress}</p>}
      {preview && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={preview} alt="Foto yang sedang diunggah" className="mt-2 h-40 w-40 rounded border border-line bg-surface-2 object-contain" />
      )}
      {error && <p role="alert" className="mt-2 rounded bg-danger/15 p-2 text-sm text-danger">{error}</p>}
      <ProjectNote token={token} project={p} />
      <div className="mt-2">
        {p.check === "recheck" && (
          <p className="mb-1 text-sm font-semibold text-amber-800">{CHECK_LABEL.recheck}: ada foto baru atau foto ditampilkan lagi.</p>
        )}
        <button type="button" disabled={busy} aria-pressed={p.check === "checked"}
          className={`min-h-14 w-full rounded-lg border-2 px-4 text-base font-bold disabled:opacity-60 ${
            p.check === "checked" ? "border-ok bg-ok text-white" : "border-accent bg-surface text-accent"}`}
          onClick={() => act("check", { action: "check", projectId: p.id, value: p.check !== "checked", seenAt: p.loadedAt })}>
          Sudah dicek ✓
        </button>
        <p className="mt-1 text-center text-xs text-muted">
          {p.check === "checked" && p.checkedAt
            ? `Ditandai ${new Date(p.checkedAt).toLocaleDateString("id-ID", { dateStyle: "medium" })}. Ketuk lagi untuk membatalkan.`
            : "Ketuk setelah Anda memeriksa proyek ini."}
        </p>
        <SaveStatus {...saving("check")} />
      </div>
    </li>
  );
}

const FILTERS = [
  { id: "all", label: "Semua" },
  { id: "has", label: "Sudah ada foto" },
  { id: "lacking", label: "Belum ada foto" },
  { id: "unchecked", label: "Belum dicek" },
] as const;

interface View {
  query: string;
  filter: (typeof FILTERS)[number]["id"];
  year: string;
  service: string;
  open: boolean;
  /** Kartu yang baru diubah: tetap tampil walau sudah tidak cocok dengan filter. */
  kept: string[];
}
const EMPTY: View = { query: "", filter: "all", year: "", service: "", open: false, kept: [] };
const select = "mt-1 min-h-12 w-full rounded border border-line bg-surface px-3 text-base";
const t = translator("id");

export function ReviewApp({ token, initial, autoPublish }: { token: string; initial: ReviewProject[]; autoPublish: boolean }) {
  const [projects, setProjects] = useState(initial);
  const [view, setView] = useState<View>(EMPTY);
  const [restored, setRestored] = useState(false);
  const scrollTo = useRef(0);
  // awalan token saja: cukup untuk membedakan tautan tanpa menyimpan tautannya
  const key = `review-view:${token.slice(0, 8)}`;
  const change = (next: Partial<View>) => setView((v) => ({ ...v, kept: [], ...next }));

  const years = [...new Set(projects.map((p) => p.year))].sort((a, b) => b - a);
  const services = GROUPS.filter((g) => projects.some((p) => matchesService(p, g.slug)));

  // pulihkan pilihan dan posisi scroll setelah halaman dimuat ulang (per tab)
  useEffect(() => {
    window.history.scrollRestoration = "manual";
    const timer = window.setTimeout(() => {
      try {
        const saved = JSON.parse(window.sessionStorage.getItem(key) ?? "null") as (View & { scroll: number }) | null;
        if (saved) {
          scrollTo.current = saved.scroll;
          setView({ ...EMPTY, ...saved });
        }
      } catch {}
      setRestored(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [key]);

  useEffect(() => {
    if (!restored) return;
    // setelah daftar tersaring tergambar, baru kembali ke posisi semula
    if (scrollTo.current) window.scrollTo(0, scrollTo.current);
    scrollTo.current = 0;
    const save = () => {
      try {
        window.sessionStorage.setItem(key, JSON.stringify({ ...view, scroll: window.scrollY }));
      } catch {}
    };
    save();
    window.addEventListener("scroll", save, { passive: true });
    return () => window.removeEventListener("scroll", save);
  }, [restored, view, key]);

  const matchesStatus = (p: ReviewProject, f: View["filter"]) =>
    f === "all" || (f === "unchecked" ? p.check !== "checked" : completeness(p.photos) === (f === "has" ? "has" : "none"));
  // pilihan tersimpan yang sudah tidak ada dalam cakupan diabaikan
  const year = years.some((y) => String(y) === view.year) ? view.year : "";
  const service = services.some((g) => g.slug === view.service) ? view.service : "";
  const tokens = searchTokens(view.query);
  const found = projects.filter(
    (p) =>
      (!year || String(p.year) === year) &&
      (!service || matchesService(p, service)) &&
      matchesAll([p.name, p.owner, p.customer, p.client, p.city, p.province, String(p.year)], tokens),
  );
  const shown = new Set(found.filter((p) => matchesStatus(p, view.filter) || view.kept.includes(p.id)).map((p) => p.id));
  const active = [view.filter !== "all", year, service].filter(Boolean).length;
  const dirty = active > 0 || view.query !== "";
  const checked = projects.filter((p) => p.check === "checked").length;

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-6">
      <h1 className="text-3xl font-bold">Review <span className="text-accent">Foto Proyek</span></h1>
      <p className="mt-1 text-sm text-muted">Pilih proyek yang ditampilkan, hapus foto yang tidak layak dari web, dan unggah foto yang kurang. Tidak ada yang terhapus permanen.</p>
      <p role="status" className="mt-3 font-semibold">{checked} dari {projects.length} proyek sudah dicek</p>
      <div aria-hidden className="mt-1 h-2 overflow-hidden rounded-full bg-line">
        <div className="h-full bg-ok" style={{ width: `${(100 * checked) / (projects.length || 1)}%` }} />
      </div>

      <div className="sticky top-0 z-40 -mx-4 mt-3 border-b border-line bg-white px-4 py-2">
        <input type="search" value={view.query} onChange={(e) => change({ query: e.target.value })} placeholder="Cari proyek, perusahaan, kota..."
          aria-label="Cari nama proyek, owner, customer, atau kota" className="min-h-12 w-full rounded border-2 border-line bg-surface px-3 text-lg" />
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <button type="button" aria-expanded={view.open} aria-controls="review-filter" onClick={() => setView((v) => ({ ...v, open: !v.open }))}
            className="min-h-12 rounded-full border-2 border-accent bg-surface px-4 text-base font-bold text-accent sm:hidden">
            {view.open ? "Tutup ▲" : `Filter${active ? ` (${active})` : ""} ▼`}
          </button>
          <span role="status" className="text-base font-semibold">{shown.size} proyek</span>
          {dirty && (
            <button type="button" onClick={() => change({ query: "", filter: "all", year: "", service: "" })}
              className="ml-auto min-h-12 whitespace-nowrap px-1 text-base font-semibold text-accent underline">
              Reset filter
            </button>
          )}
        </div>
      </div>

      <div id="review-filter" className={`mt-3 space-y-3 sm:block ${view.open ? "" : "hidden"}`}>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Status proyek">
          {FILTERS.map((f) => (
            <button key={f.id} type="button" aria-pressed={view.filter === f.id} className={`!min-h-12 !text-base ${pill(view.filter === f.id)}`}
              onClick={() => change({ filter: f.id })}>
              {f.label} ({found.filter((p) => matchesStatus(p, f.id)).length})
            </button>
          ))}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-base font-semibold">
            Tahun
            <select value={year} onChange={(e) => change({ year: e.target.value })} className={select}>
              <option value="">Semua tahun</option>
              {years.map((y) => <option key={y} value={y}>{y}</option>)}
            </select>
          </label>
          <label className="text-base font-semibold">
            Jenis layanan
            <select value={service} onChange={(e) => change({ service: e.target.value })} className={select}>
              <option value="">Semua layanan</option>
              {services.map((g) => <option key={g.slug} value={g.slug}>{t(`group.${g.slug}.label`)}</option>)}
            </select>
          </label>
        </div>
      </div>

      {restored && shown.size === 0 && <p className="mt-4 rounded border border-dashed border-line p-8 text-center text-muted">Tidak ada proyek yang cocok</p>}
      <ul className="mt-4 space-y-3">
        {projects.map((p) => (
          <ProjectCard key={p.id} token={token} project={p} autoPublish={autoPublish} shown={shown.has(p.id)}
            onChange={(next) => {
              setView((v) => ({ ...v, kept: [...new Set([...v.kept, next.id])] }));
              setProjects((all) => all.map((x) => (x.id === next.id ? next : x)));
            }} />
        ))}
      </ul>
    </div>
  );
}
