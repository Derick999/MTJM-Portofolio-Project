"use client";

import { useCallback, useEffect, useState } from "react";
import { getSupabase, hasSupabase, PHOTO_BUCKET, supabasePublic } from "./supabase";
import { slugify } from "./filters";
import type { Project, ProjectInput } from "./types";

export type AuthState = "loading" | "nosupabase" | "out" | "denied" | "in";

async function isAdmin(userId: string): Promise<boolean> {
  const sb = getSupabase()!;
  const { data } = await sb.from("admins").select("user_id").eq("user_id", userId).maybeSingle();
  return Boolean(data);
}

export function useAdminAuth() {
  const [state, setState] = useState<AuthState>(hasSupabase ? "loading" : "nosupabase");

  const check = useCallback(async () => {
    const sb = getSupabase();
    if (!sb) return;
    const { data } = await sb.auth.getSession();
    const user = data.session?.user;
    if (!user) return setState("out");
    setState((await isAdmin(user.id)) ? "in" : "denied");
  }, []);

  useEffect(() => {
    const sb = getSupabase();
    if (!sb) return;
    check();
    const { data } = sb.auth.onAuthStateChange(() => void check());
    return () => data.subscription.unsubscribe();
  }, [check]);

  const signIn = async (email: string, password: string): Promise<string | null> => {
    const sb = getSupabase()!;
    const { error } = await sb.auth.signInWithPassword({ email: email.trim(), password });
    if (error) return "Email atau password salah. Periksa lagi, lalu coba masuk kembali.";
    await check();
    return null;
  };
  const signOut = async () => {
    await getSupabase()?.auth.signOut();
    setState("out");
  };
  return { state, signIn, signOut };
}

/** Path file di bucket dari URL publik Supabase. */
function storagePath(url: string): string | null {
  const marker = `/object/public/${PHOTO_BUCKET}/`;
  const i = url.indexOf(marker);
  return i === -1 ? null : decodeURIComponent(url.slice(i + marker.length));
}

/** Unggah satu file ke bucket foto dengan sesi admin (policy storage yang membatasi). XHR dipakai demi progres. */
function putFile(path: string, file: File, token: string, onSent: (bytes: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${supabasePublic.url}/storage/v1/object/${PHOTO_BUCKET}/${path.split("/").map(encodeURIComponent).join("/")}`);
    xhr.setRequestHeader("apikey", supabasePublic.key);
    xhr.setRequestHeader("authorization", `Bearer ${token}`);
    xhr.setRequestHeader("x-upsert", "false");
    xhr.upload.onprogress = (e) => e.lengthComputable && onSent(Math.min(file.size, e.loaded));
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`upload ${xhr.status}`)));
    xhr.onerror = xhr.ontimeout = () => reject(new Error("jaringan"));
    xhr.timeout = 120_000;
    const form = new FormData(); // bentuk yang sama dengan supabase-js
    form.append("cacheControl", "31536000");
    form.append("", file);
    xhr.send(form);
  });
}

export async function uploadPhoto(photo: { full: File; thumb: File }, folder: string, onProgress?: (percent: number) => void): Promise<{ url: string; thumbPath: string }> {
  const sb = getSupabase()!;
  const token = (await sb.auth.getSession()).data.session?.access_token;
  if (!token) throw new Error("Sesi admin berakhir. Masuk lagi, lalu coba ulang.");
  const base = `${folder}/${crypto.randomUUID()}`;
  const ext = photo.full.type === "image/webp" ? "webp" : "jpg";
  const paths = [`${base}.${ext}`, `${base}_thumb.${ext}`];
  const total = photo.full.size + photo.thumb.size;
  let done = 0;
  try {
    for (const [i, file] of [photo.full, photo.thumb].entries()) {
      await putFile(paths[i], file, token, (sent) => onProgress?.(Math.round(((done + sent) / total) * 100)));
      done += file.size;
    }
  } catch {
    await sb.storage.from(PHOTO_BUCKET).remove(paths);
    throw new Error("Foto gagal diunggah. Periksa koneksi internet lalu coba lagi.");
  }
  return { url: sb.storage.from(PHOTO_BUCKET).getPublicUrl(paths[0]).data.publicUrl, thumbPath: paths[1] };
}

export interface SavedPhoto {
  url: string;
  /** Hanya untuk foto yang baru diunggah. */
  thumbPath?: string;
}

/**
 * Menyamakan baris foto dengan daftar di form. Baris lama DIPERBARUI (bukan dihapus-tulis ulang) supaya status review dan
 * thumbnail tidak hilang; unggahan pemilik yang pending/ditolak tidak disentuh.
 */
async function syncPhotos(projectId: string, photos: SavedPhoto[]) {
  const sb = getSupabase()!;
  const { error: noColumns } = await sb.from("project_photos").select("review_status").limit(1); // migrasi 006
  const { data, error } = await sb.from("project_photos").select("*").eq("project_id", projectId);
  if (error) throw new Error("Foto gagal diperbarui.");
  const rows = data as { id: string; url: string; review_status?: string }[];
  const shown = rows.filter((r) => (r.review_status ?? "approved") === "approved");
  const gone = shown.filter((r) => !photos.some((p) => p.url === r.url)).map((r) => r.id);
  if (gone.length) {
    const { error: delErr } = await sb.from("project_photos").delete().in("id", gone);
    if (delErr) throw new Error("Foto gagal diperbarui.");
  }
  for (const [sort_order, p] of photos.entries()) {
    const old = shown.find((r) => r.url === p.url);
    // disembunyikan pemilik setelah form dibuka: biarkan tersembunyi, jangan dibuat baris baru
    if (!old && rows.some((r) => r.url === p.url)) continue;
    const result = old
      ? await sb.from("project_photos").update({ sort_order }).eq("id", old.id)
      : await sb.from("project_photos").insert({
          project_id: projectId, url: p.url, sort_order,
          ...(noColumns ? {} : { review_status: "approved", source: "admin", thumb_path: p.thumbPath ?? null }),
        });
    if (result.error) throw new Error("Foto gagal disimpan.");
  }
}

/** Simpan proyek (baru atau ubah) beserta urutan foto. `photos` sudah berupa URL final. */
export async function saveProject(id: string | null, input: ProjectInput, photos: SavedPhoto[]): Promise<string> {
  const sb = getSupabase()!;
  // TODO terjemahan otomatis: bila description_en kosong, isi dari translateDescription(input.description) (src/lib/translate.ts).
  const english = input.description_en?.trim() ?? "";
  // Kolom description_en baru ada setelah migrasi 005. Bila belum ada dan kolom Inggris kosong, simpan tanpa kolom itu.
  const { error: noColumn } = await sb.from("projects").select("description_en").limit(1);
  if (noColumn && english) throw new Error("Deskripsi Inggris belum bisa disimpan. Jalankan supabase/migrations/005_description_en.sql di Supabase, lalu coba lagi.");
  const row: ProjectInput | Omit<ProjectInput, "description_en"> = { ...input, description_en: english };
  if (noColumn) delete (row as Partial<ProjectInput>).description_en;
  let projectId = id;
  if (projectId) {
    const { error } = await sb.from("projects").update(row).eq("id", projectId);
    if (error) throw new Error("Data proyek gagal disimpan.");
  } else {
    const base = slugify(`${input.name}-${input.year}`) || "proyek";
    // Slug harus unik: bila bentrok, tambahkan akhiran acak.
    for (let i = 0; i < 4 && !projectId; i++) {
      const slug = i === 0 ? base : `${base}-${Math.random().toString(36).slice(2, 6)}`;
      const { data, error } = await sb.from("projects").insert({ ...row, slug }).select("id").single();
      if (!error) projectId = data.id as string;
    }
    if (!projectId) throw new Error("Data proyek gagal disimpan.");
  }
  await syncPhotos(projectId, photos);
  return projectId;
}

export async function removeStorageFiles(urls: string[]) {
  // thumbnail ikut dihapus; menghapus file yang tidak ada (foto lama tanpa thumbnail) tidak apa-apa
  const paths = urls.map(storagePath).filter((p): p is string => Boolean(p)).flatMap((p) => [p, p.replace(/\.(webp|jpg)$/, "_thumb.$1")]);
  if (paths.length) await getSupabase()?.storage.from(PHOTO_BUCKET).remove(paths);
}

export async function deleteProject(p: Project) {
  const sb = getSupabase()!;
  const { error } = await sb.from("projects").delete().eq("id", p.id);
  if (error) throw new Error("Proyek gagal dihapus.");
  await removeStorageFiles(p.photos);
}
