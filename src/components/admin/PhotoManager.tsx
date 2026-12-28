"use client";

import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { removeStorageFiles, uploadPhoto } from "@/lib/admin";
import { checkOriginal, compressPhoto, formatBytes, MAX_PHOTOS } from "@/lib/photos";
import { STAGES, UPLOAD_TYPES, type Stage } from "@/lib/review/shared";

const PARALLEL = 2; // foto yang diproses bersamaan

/** Satu foto di daftar: sudah tersimpan (tanpa status) atau baru di-drop (lewat antrean unggah). */
export interface PhotoItem {
  key: string;
  url: string; // URL di storage; kosong selama belum selesai diunggah
  stage: Stage;
  file?: File;
  preview?: string;
  status?: "waiting" | "compressing" | "uploading" | "done" | "error";
  progress?: number;
  size?: number; // ukuran setelah dikompres
  thumbPath?: string;
  error?: string;
}

export const isBusy = (p: PhotoItem) => p.status === "waiting" || p.status === "compressing" || p.status === "uploading";

interface Props {
  items: PhotoItem[];
  onChange: Dispatch<SetStateAction<PhotoItem[]>>;
  folder: string;
  disabled?: boolean;
}

const STATUS_TEXT = { waiting: "Menunggu giliran", compressing: "Mengompres", uploading: "Mengupload", done: "Selesai", error: "Gagal" };

export function PhotoManager({ items, onChange, folder, disabled }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [stage, setStage] = useState<Stage>("progress"); // tahap untuk semua foto yang di-drop
  const [over, setOver] = useState(false);
  const running = useRef(new Set<string>());
  const removed = useRef(new Set<string>());
  const alive = useRef(true);
  const full = items.length >= MAX_PHOTOS;

  const patch = (key: string, p: Partial<PhotoItem>) => onChange((list) => list.map((x) => (x.key === key ? { ...x, ...p } : x)));

  const run = async ({ key, file }: PhotoItem) => {
    let result: Partial<PhotoItem>;
    try {
      await Promise.resolve(); // jangan mengubah state langsung di dalam effect
      patch(key, { status: "compressing", error: undefined, progress: 0 });
      const photo = await compressPhoto(file!);
      if (removed.current.has(key) || !alive.current) return;
      patch(key, { status: "uploading", size: photo.full.size });
      const { url, thumbPath } = await uploadPhoto(photo, folder, (progress) => patch(key, { progress }));
      // dihapus atau halaman ditinggalkan selagi mengunggah: buang file-nya
      if (removed.current.has(key) || !alive.current) return void (await removeStorageFiles([url]).catch(() => {}));
      result = { status: "done", url, thumbPath };
    } catch (e) {
      result = { status: "error", error: e instanceof Error ? e.message : "Gagal diproses." };
    } finally {
      running.current.delete(key);
    }
    patch(key, result);
  };

  useEffect(() => {
    for (const item of items) {
      if (running.current.size >= PARALLEL) break;
      if (item.status !== "waiting" || running.current.has(item.key)) continue;
      running.current.add(item.key);
      void run(item);
    }
  });

  useEffect(() => {
    alive.current = true;
    // file yang meleset dari area drop jangan sampai dibuka browser (halaman form jadi hilang)
    const block = (e: DragEvent) => { if (e.dataTransfer?.types.includes("Files")) e.preventDefault(); };
    window.addEventListener("dragover", block);
    window.addEventListener("drop", block);
    return () => {
      alive.current = false;
      window.removeEventListener("dragover", block);
      window.removeEventListener("drop", block);
    };
  }, []);

  const add = (files: FileList | null) => {
    if (!files?.length || disabled) return;
    const errs: string[] = [];
    const next: PhotoItem[] = [];
    for (const f of Array.from(files)) {
      const bad = checkOriginal(f);
      if (bad) errs.push(bad);
      else if (items.length + next.length >= MAX_PHOTOS) {
        errs.push(`Maksimal ${MAX_PHOTOS} foto per proyek. Foto lainnya tidak ditambahkan.`);
        break;
      } else next.push({ key: crypto.randomUUID(), url: "", file: f, preview: URL.createObjectURL(f), status: "waiting", stage });
    }
    setErrors(errs);
    if (next.length) onChange((list) => [...list, ...next]);
    if (input.current) input.current.value = "";
  };

  const move = (i: number, d: -1 | 1) => {
    const next = [...items];
    const j = i + d;
    if (j < 0 || j >= next.length) return;
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };

  const remove = (it: PhotoItem) => {
    removed.current.add(it.key);
    if (it.preview) URL.revokeObjectURL(it.preview);
    // unggahan baru yang belum disimpan langsung dihapus; foto lama baru dihapus saat proyek disimpan
    if (it.status === "done") void removeStorageFiles([it.url]).catch(() => {});
    onChange((list) => list.filter((x) => x.key !== it.key));
  };

  return (
    <div>
      <label className="text-sm">
        Tahap untuk foto yang ditambahkan{" "}
        <select value={stage} onChange={(e) => setStage(e.target.value as Stage)} className="min-h-11 rounded border border-line bg-surface-2 px-2">
          {STAGES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
        </select>
      </label>

      <button
        type="button"
        disabled={disabled || full}
        onClick={() => input.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false); }}
        onDrop={(e) => { e.preventDefault(); setOver(false); if (!full) add(e.dataTransfer.files); }}
        className={`mt-2 flex min-h-32 w-full flex-col items-center justify-center rounded-lg border-2 border-dashed px-4 py-6 text-center enabled:hover:bg-accent/10 disabled:opacity-40 ${over ? "border-accent bg-accent/10" : "border-line"}`}
      >
        <span className="font-semibold text-accent">{over ? "Lepaskan untuk mengunggah" : "Tarik foto ke sini"}</span>
        <span className="text-sm text-muted">atau klik untuk memilih. JPG, PNG, WebP, maks 10 MB per foto.</span>
      </button>
      <input ref={input} type="file" accept={UPLOAD_TYPES.join(",")} multiple className="sr-only" onChange={(e) => add(e.target.files)} tabIndex={-1} aria-label="Pilih foto proyek" />
      <p className="mt-1 text-xs text-muted">
        {items.length} dari {MAX_PHOTOS} foto (minimal 1). Foto dikecilkan lalu diunggah, dan baru masuk ke proyek setelah <strong>Simpan proyek</strong>. Foto pertama jadi foto sampul.
      </p>

      {errors.length > 0 && (
        <ul role="alert" className="mt-2 space-y-1 rounded bg-danger/15 p-3 text-sm text-danger">
          {errors.map((e, i) => <li key={i}>{e}</li>)}
        </ul>
      )}

      {items.length > 0 && (
        <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {items.map((it, i) => (
            <li key={it.key} className="flex flex-col overflow-hidden rounded-lg border border-line bg-surface">
              <div className="relative aspect-[4/3] bg-surface-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={it.preview ?? it.url} alt={`Pratinjau foto ${i + 1}`} className="absolute inset-0 h-full w-full object-cover" />
                {i === 0 && <span className="absolute left-1 top-1 rounded bg-accent px-2 py-0.5 text-xs font-bold text-white">Sampul</span>}
              </div>
              {it.status && (
                <div className="space-y-1 border-b border-line px-2 py-1.5 text-xs" aria-live="polite">
                  <p className={it.status === "error" ? "font-semibold text-danger" : it.status === "done" ? "font-semibold text-ok" : "text-muted"}>
                    {STATUS_TEXT[it.status]}
                    {it.status === "uploading" && ` ${it.progress ?? 0}%`}
                  </p>
                  {it.status === "uploading" && <progress value={it.progress ?? 0} max={100} aria-label={`Progres unggah foto ${i + 1}`} className="h-1.5 w-full" />}
                  {it.file && <p className="text-muted">{formatBytes(it.file.size)}{it.size ? ` → ${formatBytes(it.size)}` : ""}</p>}
                  {it.status === "error" && (
                    <>
                      <p className="text-danger">{it.error}</p>
                      <button type="button" disabled={disabled} onClick={() => patch(it.key, { status: "waiting", error: undefined })}
                        className="min-h-11 rounded-lg border border-accent px-3 text-sm font-semibold text-accent">Coba lagi</button>
                    </>
                  )}
                </div>
              )}
              <select value={it.stage} onChange={(e) => patch(it.key, { stage: e.target.value as Stage })}
                aria-label={`Jenis foto ${i + 1}`} className="w-full border-b border-line bg-surface px-2 py-1.5 text-xs">
                {STAGES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
              </select>
              <div className="mt-auto flex items-center justify-between gap-1 p-1.5">
                <div className="flex gap-1">
                  <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Geser foto ${i + 1} ke depan`}
                    className="min-h-11 min-w-11 rounded-lg border border-line text-base disabled:opacity-30">&larr;</button>
                  <button type="button" onClick={() => move(i, 1)} disabled={i === items.length - 1} aria-label={`Geser foto ${i + 1} ke belakang`}
                    className="min-h-11 min-w-11 rounded-lg border border-line text-base disabled:opacity-30">&rarr;</button>
                </div>
                <button type="button" disabled={disabled} onClick={() => remove(it)} className="min-h-11 rounded-lg border border-danger/50 px-3 text-sm text-danger">Hapus</button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
