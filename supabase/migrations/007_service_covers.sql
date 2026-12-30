-- Cover kartu "Layanan Kami" di beranda, diatur dari /admin/cover. Satu baris per group layanan; tanpa baris = otomatis.
-- Idempotent: aman dijalankan lebih dari sekali. Butuh 001 (fungsi public.is_admin). Tidak mengubah tabel lain.
-- Jalankan di Supabase: SQL Editor -> New query -> paste -> Run.
-- File gambar unggahan memakai bucket project-photos (folder covers/), jadi tidak perlu policy storage baru.

create table if not exists public.service_covers (
  group_slug text primary key,
  source     text not null check (source in ('project','upload')),
  url        text not null,                 -- URL foto proyek terpilih, atau URL gambar unggahan
  label      text not null default '',      -- hanya untuk gambar unggahan (foto proyek memakai nama proyeknya)
  pos_x      text not null default 'center' check (pos_x in ('left','center','right')),
  pos_y      text not null default 'center' check (pos_y in ('top','center','bottom')),
  updated_at timestamptz not null default now()
);

alter table public.service_covers enable row level security;

drop policy if exists "service_covers_read" on public.service_covers;
create policy "service_covers_read" on public.service_covers for select using (true);

drop policy if exists "service_covers_admin" on public.service_covers;
create policy "service_covers_admin" on public.service_covers
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

revoke all on public.service_covers from anon, authenticated;
grant select on public.service_covers to anon, authenticated;
grant insert, update, delete on public.service_covers to authenticated;

notify pgrst, 'reload schema';
