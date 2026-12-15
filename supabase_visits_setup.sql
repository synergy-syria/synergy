-- Synergy Catalog: private visit counting (optional upgrade).
-- Run in Supabase Dashboard > SQL Editor, then tell Muse to switch the
-- counter guard in supabase-sync.js from Abacus to these RPCs.
-- Stores only a per-day count: no IPs, no user agents, no personal data.
-- Customers can only increment via record_visit(); only catalog admins
-- can read counts via visit_counts().

create table if not exists public.site_visits (
  day date primary key,
  count integer not null default 0
);

alter table public.site_visits enable row level security;
-- No direct table policies: anon/authenticated cannot read or write rows.

create or replace function public.record_visit()
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.site_visits (day, count)
  values ((now() at time zone 'Asia/Damascus')::date, 1)
  on conflict (day) do update set count = public.site_visits.count + 1;
$$;

create or replace function public.visit_counts()
returns table (day date, count integer)
language sql
security definer
set search_path = public
as $$
  select v.day, v.count
  from public.site_visits v
  where exists (
    select 1 from public.catalog_admins a where a.user_id = auth.uid()
  )
  order by v.day desc
  limit 30;
$$;

revoke all on function public.record_visit() from public;
revoke all on function public.visit_counts() from public;
grant execute on function public.record_visit() to anon, authenticated;
grant execute on function public.visit_counts() to authenticated;
