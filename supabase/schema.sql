-- Stori PostgreSQL Schema for Supabase
-- Run this script in your Supabase SQL Editor to enable persistent cloud storage.

create table if not exists public.stori_users (
  id text primary key,
  name text not null,
  email text not null unique,
  role text not null default 'Author & Screenwriter',
  password_hash text not null,
  password_salt text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.stori_projects (
  id text primary key,
  user_id text not null references public.stori_users(id) on delete cascade,
  title text not null,
  primary_format text not null,
  payload jsonb not null,
  updated_at timestamptz not null default now()
);

create index if not exists idx_stori_projects_user_id on public.stori_projects(user_id);

alter table public.stori_users enable row level security;
alter table public.stori_projects enable row level security;

-- Service-role server routes manage authenticated user sessions and project sync.
create policy "Service role full access on stori_users"
  on public.stori_users
  for all
  using (auth.role() = 'service_role')
  with check (auth.role() = 'service_role');

create policy "Service role full access on stori_projects"
  on public.stori_projects
  for all
  using (auth.role() = 'service_role')
  with check (auth.role() = 'service_role');
