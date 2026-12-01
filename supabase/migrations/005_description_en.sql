-- Situs dwibahasa: kolom deskripsi bahasa Inggris. Kolom `description` yang sudah ada diperlakukan sebagai bahasa Indonesia.
-- Idempotent: aman dijalankan lebih dari sekali. Tidak mengubah data yang ada; RLS tidak berubah.
-- Jalankan SEBELUM supabase/seed/004_projects_import.sql (versi baru) dan supabase/seed/005_descriptions_bilingual.sql.

alter table public.projects add column if not exists description_en text;

comment on column public.projects.description is 'Deskripsi proyek (bahasa Indonesia).';
comment on column public.projects.description_en is 'Deskripsi proyek (bahasa Inggris, opsional). Kosong = situs Inggris menampilkan deskripsi Indonesia.';
