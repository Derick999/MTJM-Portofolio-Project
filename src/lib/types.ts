import type { CategoryId } from "./categories";
import type { Stage, Visibility } from "./review/shared";

export type LocationPrecision = "city" | "city-approx" | "province";

export type StatusData = "published" | "draft";

/** Keterangan per foto yang tayang, dikunci dengan URL-nya. */
export interface PhotoInfo {
  stage: Stage;
  /** URL thumbnail; foto lama tanpa thumbnail memakai foto penuh. */
  thumb: string;
}

export interface Project {
  id: string;
  slug: string;
  /** DEPRECATED: dipertahankan untuk kompatibilitas database; UI memakai `services`. */
  category: CategoryId;
  /** Slug layanan (src/config/services.ts); elemen pertama = layanan utama. */
  services: string[];
  name: string;
  /** Klien (lama): diisi owner, atau customer bila owner kosong. UI memakai owner/customer. */
  client: string;
  owner: string;
  customer: string;
  year: number;
  province: string;
  city: string;
  lat: number;
  lng: number;
  /** city = kota/kabupaten; city-approx = titik pusat kota (mis. hanya "Jakarta"), city kosong; province = titik provinsi, city kosong. */
  location_precision: LocationPrecision;
  /** Bahasa Indonesia. */
  description: string;
  /** Bahasa Inggris (opsional; kolom dari migrasi 005). */
  description_en?: string;
  scope: string;
  status_data: StatusData;
  admin_note: string;
  created_at: string;
  photos: string[];
  photoInfo?: Record<string, PhotoInfo>;
  /** Pilihan pemilik (migrasi 006). "hidden" tidak tampil di web publik. */
  owner_visibility?: Visibility;
}

/** Bentuk input form admin (tanpa kolom otomatis). */
export type ProjectInput = Omit<Project, "id" | "slug" | "created_at" | "photos" | "photoInfo" | "owner_visibility">;
