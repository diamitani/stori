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
