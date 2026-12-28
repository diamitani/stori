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
