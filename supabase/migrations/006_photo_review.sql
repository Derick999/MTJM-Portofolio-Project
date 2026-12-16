-- Review & kumpulkan foto oleh pemilik (halaman /review/[token]).
-- Idempotent: aman dijalankan lebih dari sekali. Jalankan setelah 001-005: SQL Editor -> New query -> paste -> Run.
-- Setelah ini, isi env SUPABASE_SERVICE_ROLE_KEY (hanya di server: .env.local dan Vercel) lalu deploy.

-- ============ Foto proyek ============
alter table public.project_photos add column if not exists stage text not null default 'progress';

-- Backfill HANYA saat kolom pertama kali dibuat: semua foto yang sudah ada menjadi 'approved' (tetap tayang).
-- Dijalankan ulang tidak akan menyetujui foto pending baru.
do $$
begin
  if not exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'project_photos' and column_name = 'review_status') then
    alter table public.project_photos add column review_status text not null default 'approved';
    alter table public.project_photos alter column review_status set default 'pending';
  end if;
end $$;

alter table public.project_photos add column if not exists source text not null default 'admin';
alter table public.project_photos add column if not exists review_note text;
alter table public.project_photos add column if not exists thumb_path text;
alter table public.project_photos add column if not exists staging_path text;                      -- unggahan pemilik yang belum terbit
alter table public.project_photos add column if not exists created_at timestamptz not null default now();
alter table public.project_photos add column if not exists reviewed_at timestamptz;               -- keputusan terakhir
alter table public.project_photos add column if not exists owner_reviewed_at timestamptz;
alter table public.project_photos add column if not exists admin_locked boolean not null default false; -- dicabut admin: pemilik tidak bisa membatalkan

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'project_photos_stage_check') then
    alter table public.project_photos add constraint project_photos_stage_check check (stage in ('progress','final','detail'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'project_photos_review_status_check') then
    alter table public.project_photos add constraint project_photos_review_status_check check (review_status in ('pending','approved','rejected'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'project_photos_source_check') then
    alter table public.project_photos add constraint project_photos_source_check check (source in ('admin','owner'));
  end if;
end $$;

-- Foto dari admin tidak pernah masuk antrean moderasi (juga untuk seed SQL dan versi situs lama yang belum mengisi kolom ini).
create or replace function public.project_photos_admin_default()
returns trigger language plpgsql as $$
begin
  if new.source = 'admin' and new.review_status = 'pending' then
    new.review_status := 'approved';
  end if;
  return new;
end $$;
drop trigger if exists project_photos_admin_default on public.project_photos;
create trigger project_photos_admin_default before insert on public.project_photos
  for each row execute function public.project_photos_admin_default();

-- ============ Proyek ============
-- Backfill hanya saat kolom pertama kali dibuat: yang tampil publik sekarang = 'visible'. Draft tetap tidak tampil (status_data).
do $$
begin
  if not exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'projects' and column_name = 'owner_visibility') then
    alter table public.projects add column owner_visibility text not null default 'undecided';
    update public.projects set owner_visibility = 'visible' where status_data = 'published';
  end if;
  if not exists (select 1 from pg_constraint where conname = 'projects_owner_visibility_check') then
    alter table public.projects add constraint projects_owner_visibility_check check (owner_visibility in ('visible','hidden','undecided'));
  end if;
end $$;
alter table public.projects add column if not exists owner_visibility_note text;
alter table public.projects add column if not exists owner_reviewed_at timestamptz;

-- ============ Tautan review dan log ============
create table if not exists public.review_tokens (
  id               uuid primary key default gen_random_uuid(),
  label            text not null default '',
  token_hash       text not null unique,
  pin_hash         text,
  project_ids      uuid[],                 -- null = semua proyek
  auto_publish     boolean not null default false,
  expires_at       timestamptz not null,
  revoked_at       timestamptz,
  pin_attempts     int not null default 0,
  pin_window_start timestamptz,
  created_at       timestamptz not null default now()
);
alter table public.review_tokens add column if not exists auto_publish boolean not null default false;

create table if not exists public.photo_review_log (
  id         uuid primary key default gen_random_uuid(),
  photo_id   uuid,
  project_id uuid,
  token_id   uuid references public.review_tokens(id) on delete set null, -- null = keputusan admin
  decision   text not null,
  note       text,
  created_at timestamptz not null default now()
);
create index if not exists photo_review_log_token_idx on public.photo_review_log(token_id, decision, created_at);

-- Tanpa policy = anon dan authenticated tidak bisa apa-apa; hanya service role (server) yang mengakses.
alter table public.review_tokens    enable row level security;
alter table public.photo_review_log enable row level security;
revoke all on public.review_tokens, public.photo_review_log from anon, authenticated;

-- Batas percobaan PIN (atomik): maksimal 5 kali per 15 menit.
create or replace function public.review_pin_try(p_token uuid)
returns boolean language sql security definer set search_path = public as $$
  update public.review_tokens set
    pin_attempts = case when pin_window_start is null or pin_window_start < now() - interval '15 minutes' then 1 else pin_attempts + 1 end,
    pin_window_start = case when pin_window_start is null or pin_window_start < now() - interval '15 minutes' then now() else pin_window_start end
  where id = p_token
  returning pin_attempts <= 5;
$$;

-- Batas unggahan per token per jam (atomik). Mengembalikan id baris log, atau null bila jatah habis.
create or replace function public.review_reserve_upload(p_token uuid, p_project uuid, p_max int)
returns uuid language plpgsql security definer set search_path = public as $$
declare new_id uuid;
begin
  perform 1 from public.review_tokens where id = p_token for update;
  if (select count(*) from public.photo_review_log
      where token_id = p_token and decision = 'upload' and created_at > now() - interval '1 hour') >= p_max then
    return null;
  end if;
  insert into public.photo_review_log (token_id, project_id, decision) values (p_token, p_project, 'upload') returning id into new_id;
  return new_id;
end $$;

revoke all on function public.review_pin_try(uuid) from public, anon, authenticated;
revoke all on function public.review_reserve_upload(uuid, uuid, int) from public, anon, authenticated;
grant execute on function public.review_pin_try(uuid) to service_role;
grant execute on function public.review_reserve_upload(uuid, uuid, int) to service_role;

-- ============ RLS publik ============
drop policy if exists "projects_read_published" on public.projects;
create policy "projects_read_published" on public.projects
  for select using ((status_data = 'published' and owner_visibility <> 'hidden') or public.is_admin());

drop policy if exists "photos_read_published" on public.project_photos;
create policy "photos_read_published" on public.project_photos
  for select using (
    public.is_admin()
    or (review_status = 'approved' and exists (
      select 1 from public.projects p where p.id = project_id and p.status_data = 'published' and p.owner_visibility <> 'hidden'))
  );

-- ============ Storage ============
-- Foto WebP 2000 px bisa lebih dari 1 MB: batas bucket publik dinaikkan.
update storage.buckets set file_size_limit = 5242880 where id = 'project-photos';

-- Bucket PRIVAT untuk unggahan pemilik (tanpa policy: hanya service role dan signed URL).
-- Bila baris ini gagal, buat manual: Storage -> New bucket -> nama "photo-staging", Public = OFF, batas 10 MB, jpeg/png/webp.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photo-staging', 'photo-staging', false, 10485760, array['image/webp','image/jpeg','image/png'])
on conflict (id) do update set public = false, file_size_limit = 10485760;

notify pgrst, 'reload schema';
