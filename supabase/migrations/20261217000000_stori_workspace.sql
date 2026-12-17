-- Stori workspace: file storage, version history, saved documents and an activity log.
-- Run after 20261216000000_stori_platform.sql. Safe to re-run.
--
-- How the pieces fit:
--   stori-workspace bucket ... the actual files (manuscripts, scripts, contracts, images, audio)
--   stori_assets ............. one row per file: name, kind, size, which project it belongs to
--   stori_project_versions ... full snapshots of a project you can restore ("version history")
--   stori_documents .......... pitches, query letters, filled templates and agent write-ups
--   stori_activity ........... who did what and when (uploads, restores, approvals)
--
-- Every file path starts with the owner's user id: <user_id>/<project_id>/<file>.
-- Storage policies below use that first folder to keep each writer's files private.

-- ---------------------------------------------------------------------------
-- Storage bucket (private). 50 MB per file, common writing/production formats.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'stori-workspace',
  'stori-workspace',
  false,
  52428800,
  array[
    'text/plain', 'text/markdown', 'text/csv', 'application/json', 'application/octet-stream',
    'application/pdf', 'application/rtf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.ms-excel',
    'application/zip',
    'image/png', 'image/jpeg', 'image/webp', 'image/gif',
    'audio/mpeg', 'audio/wav', 'audio/x-wav', 'audio/mp4', 'audio/x-m4a',
    'video/mp4', 'video/quicktime'
  ]
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Stori workspace: owner read" on storage.objects;
create policy "Stori workspace: owner read" on storage.objects
  for select to authenticated
  using (bucket_id = 'stori-workspace' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "Stori workspace: owner insert" on storage.objects;
create policy "Stori workspace: owner insert" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'stori-workspace' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "Stori workspace: owner update" on storage.objects;
create policy "Stori workspace: owner update" on storage.objects
  for update to authenticated
  using (bucket_id = 'stori-workspace' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'stori-workspace' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "Stori workspace: owner delete" on storage.objects;
create policy "Stori workspace: owner delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'stori-workspace' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- ---------------------------------------------------------------------------
-- Files
-- ---------------------------------------------------------------------------
create table if not exists public.stori_assets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  project_id text not null,
  kind text not null default 'other'
    check (kind in ('manuscript', 'screenplay', 'reference', 'research', 'contract', 'image', 'audio', 'video', 'export', 'other')),
  file_name text not null check (char_length(file_name) between 1 and 200),
  storage_path text not null unique,
  mime_type text not null,
  size_bytes bigint not null check (size_bytes between 0 and 52428800),
  notes text not null default '' check (char_length(notes) <= 2000),
  created_at timestamptz not null default now()
);
create index if not exists idx_stori_assets_project on public.stori_assets(user_id, project_id, created_at desc);

-- Total bytes a user stores, for plan storage limits.
create or replace function public.stori_storage_used(p_user_id uuid)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(size_bytes), 0)::bigint from public.stori_assets where user_id = p_user_id;
$$;
revoke all on function public.stori_storage_used(uuid) from public, anon, authenticated;
grant execute on function public.stori_storage_used(uuid) to service_role;

-- ---------------------------------------------------------------------------
-- Version history
-- ---------------------------------------------------------------------------
create table if not exists public.stori_project_versions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  project_id text not null,
  label text not null default '' check (char_length(label) <= 140),
  source text not null default 'manual' check (source in ('autosave', 'manual', 'agent', 'restore', 'import')),
  word_count integer not null default 0,
  payload jsonb not null,
  created_at timestamptz not null default now()
);
create index if not exists idx_stori_versions_project on public.stori_project_versions(user_id, project_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Saved documents (Markdown)
-- ---------------------------------------------------------------------------
create table if not exists public.stori_documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  project_id text not null,
  title text not null check (char_length(title) between 1 and 200),
  kind text not null default 'note' check (kind in ('template', 'agent', 'pitch', 'legal', 'note', 'other')),
  template_slug text,
  body text not null default '' check (char_length(body) <= 200000),
  status text not null default 'draft' check (status in ('draft', 'final')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_stori_documents_project on public.stori_documents(user_id, project_id, updated_at desc);

-- ---------------------------------------------------------------------------
-- Activity log
-- ---------------------------------------------------------------------------
create table if not exists public.stori_activity (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  project_id text,
  action text not null,
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists idx_stori_activity_project on public.stori_activity(user_id, project_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Keep updated_at honest
-- ---------------------------------------------------------------------------
create or replace function public.stori_touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists stori_documents_touch on public.stori_documents;
create trigger stori_documents_touch before update on public.stori_documents
  for each row execute function public.stori_touch_updated_at();

drop trigger if exists stori_profiles_touch on public.stori_profiles;
create trigger stori_profiles_touch before update on public.stori_profiles
  for each row execute function public.stori_touch_updated_at();

-- ---------------------------------------------------------------------------
-- Row Level Security (the server uses the service role; these protect browser access)
-- ---------------------------------------------------------------------------
alter table public.stori_assets enable row level security;
alter table public.stori_project_versions enable row level security;
alter table public.stori_documents enable row level security;
alter table public.stori_activity enable row level security;

drop policy if exists "Own assets: read" on public.stori_assets;
create policy "Own assets: read" on public.stori_assets
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "Own versions: read" on public.stori_project_versions;
create policy "Own versions: read" on public.stori_project_versions
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "Own documents: all" on public.stori_documents;
create policy "Own documents: all" on public.stori_documents
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Own activity: read" on public.stori_activity;
create policy "Own activity: read" on public.stori_activity
  for select to authenticated using ((select auth.uid()) = user_id);
