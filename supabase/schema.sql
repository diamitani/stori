-- Stori database: both migrations combined (supabase/migrations/*), in order.
-- Paste into the Supabase SQL Editor, or use the CLI (supabase db push). Safe to re-run.

-- Stori platform schema (Supabase Auth edition).
-- Apply with the Supabase CLI (`supabase db push`) or paste into the SQL Editor.
-- Safe to re-run: every statement is idempotent.

-- ---------------------------------------------------------------------------
-- Profiles: one row per Supabase Auth user, created automatically on sign-up.
-- ---------------------------------------------------------------------------
create table if not exists public.stori_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null default '',
  email text not null default '',
  role text not null default 'Author & Screenwriter',
  plan text not null default 'free' check (plan in ('free', 'pro', 'studio')),
  sandbox_instance_id text,
  stripe_customer_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.stori_handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.stori_profiles (id, name, email, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'name', split_part(new.email, '@', 1)),
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'role', 'Author & Screenwriter')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists stori_on_auth_user_created on auth.users;
create trigger stori_on_auth_user_created
  after insert on auth.users
  for each row execute function public.stori_handle_new_user();

-- ---------------------------------------------------------------------------
-- Projects (the full StoryProject JSON lives in payload).
-- ---------------------------------------------------------------------------
-- Keyed by (user_id, id): project ids are made in the browser (and sample stories
-- share ids), so two people can never overwrite each other's copy.
create table if not exists public.stori_projects (
  user_id uuid not null references auth.users(id) on delete cascade,
  id text not null check (char_length(id) between 1 and 120),
  title text not null,
  primary_format text not null,
  payload jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);
create index if not exists idx_stori_projects_user_id on public.stori_projects(user_id, updated_at desc);

-- ---------------------------------------------------------------------------
-- Usage metering: one row per AI action (or batch of actions).
-- ---------------------------------------------------------------------------
create table if not exists public.stori_usage_events (
  id bigint generated always as identity primary key,
  user_id uuid references auth.users(id) on delete set null,
  ip_hash text not null,
  kind text not null,
  units integer not null default 1,
  model text,
  input_tokens integer not null default 0,
  output_tokens integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists idx_stori_usage_user_day on public.stori_usage_events(user_id, created_at);
create index if not exists idx_stori_usage_ip_day on public.stori_usage_events(ip_hash, created_at) where user_id is null;

create or replace function public.stori_usage_today(p_user_id uuid, p_ip_hash text)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(units), 0)::integer
  from public.stori_usage_events
  where created_at >= date_trunc('day', now() at time zone 'utc') at time zone 'utc'
    and (
      (p_user_id is not null and user_id = p_user_id)
      or (p_user_id is null and user_id is null and ip_hash = p_ip_hash)
    );
$$;
revoke all on function public.stori_usage_today(uuid, text) from public, anon, authenticated;
grant execute on function public.stori_usage_today(uuid, text) to service_role;

-- ---------------------------------------------------------------------------
-- Agent run log: every Showrunner turn, its tool steps, citations and token cost.
-- ---------------------------------------------------------------------------
create table if not exists public.stori_agent_runs (
  id text primary key,
  user_id uuid references auth.users(id) on delete set null,
  project_id text not null,
  user_message text not null,
  reply text not null,
  steps jsonb not null default '[]'::jsonb,
  citations jsonb not null default '[]'::jsonb,
  provider text,
  model text,
  input_tokens integer not null default 0,
  output_tokens integer not null default 0,
  action_units integer not null default 1,
  created_at timestamptz not null default now()
);
create index if not exists idx_stori_agent_runs_user on public.stori_agent_runs(user_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Marketing forms.
-- ---------------------------------------------------------------------------
create table if not exists public.stori_subscribers (
  id text primary key,
  email text not null unique,
  created_at timestamptz not null default now()
);

create table if not exists public.stori_inquiries (
  id text primary key,
  name text not null,
  email text not null,
  project_type text not null,
  message text not null,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Row Level Security. The Stori server uses the service role (bypasses RLS).
-- These policies make the tables safe if you ever query them from the browser
-- with a user's own session: people can only see their own rows.
-- ---------------------------------------------------------------------------
alter table public.stori_profiles enable row level security;
alter table public.stori_projects enable row level security;
alter table public.stori_usage_events enable row level security;
alter table public.stori_agent_runs enable row level security;
alter table public.stori_subscribers enable row level security;
alter table public.stori_inquiries enable row level security;

drop policy if exists "Own profile: read" on public.stori_profiles;
create policy "Own profile: read" on public.stori_profiles
  for select to authenticated using ((select auth.uid()) = id);

drop policy if exists "Own projects: all" on public.stori_projects;
create policy "Own projects: all" on public.stori_projects
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Own usage: read" on public.stori_usage_events;
create policy "Own usage: read" on public.stori_usage_events
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "Own agent runs: read" on public.stori_agent_runs;
create policy "Own agent runs: read" on public.stori_agent_runs
  for select to authenticated using ((select auth.uid()) = user_id);
-- stori_subscribers / stori_inquiries: no browser policies (server-only).
-- Plan changes (free → pro) are made by the server or billing webhooks, never by users:
-- there is deliberately no UPDATE policy on stori_profiles.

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

-- Billing support. Safe to re-run.
-- Billing alerts (refunds, disputes) are not tied to one writer.
alter table public.stori_activity alter column user_id drop not null;

create index if not exists idx_stori_profiles_stripe_customer
  on public.stori_profiles(stripe_customer_id);

-- AI actions used today by guests and free users together (protects the AI bill).
create or replace function public.stori_free_usage_today()
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(e.units), 0)::integer
  from public.stori_usage_events e
  left join public.stori_profiles p on p.id = e.user_id
  where e.created_at >= date_trunc('day', now() at time zone 'utc') at time zone 'utc'
    and coalesce(p.plan, 'free') = 'free';
$$;
revoke all on function public.stori_free_usage_today() from public, anon, authenticated;
grant execute on function public.stori_free_usage_today() to service_role;
