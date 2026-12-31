-- v529: rep-only customer-name autocomplete.
-- Source of truth: Google Sheet «سينرجي — داتا الزباين»
-- (18TafLMKuidTAPtuLt0Z9i2VGW1W6xTFj7hx1T8f4S3c).
-- Names live in a private table; no anon/customer read.
-- Run in Supabase Dashboard > SQL Editor, then run the
-- locally generated seed (names never enter this repo).
create schema if not exists private;
revoke all on schema private from anon, authenticated;

create table if not exists private.customer_names (
  name text primary key,
  person text,
  place text,
  updated_at timestamptz not null default now()
);
revoke all on private.customer_names from anon, authenticated;

create or replace function public.get_customer_names()
returns table (name text, person text, place text)
language plpgsql security definer
set search_path = public, private
as $$
begin
  if auth.uid() is null or not exists (
    select 1 from public.catalog_admins a
    where a.user_id = auth.uid()
  ) then
    raise exception 'not admin';
  end if;
  return query
    select c.name, c.person, c.place
    from private.customer_names c
    order by c.name;
end;
$$;
revoke all on function public.get_customer_names()
  from public, anon;
grant execute on function public.get_customer_names()
  to authenticated;

-- Admin-only full replace, for re-syncing from the sheet.
create or replace function public.sync_customer_names(
  p_rows jsonb)
returns int
language plpgsql security definer
set search_path = public, private
as $$
declare v_count int;
begin
  if auth.uid() is null or not exists (
    select 1 from public.catalog_admins a
    where a.user_id = auth.uid()
  ) then
    raise exception 'not admin';
  end if;
  delete from private.customer_names;
  insert into private.customer_names (name, person, place)
  select distinct on (trim(r->>'name'))
    trim(r->>'name'),
    nullif(trim(coalesce(r->>'person','')), ''),
    nullif(trim(coalesce(r->>'place','')), '')
  from jsonb_array_elements(p_rows) r
  where nullif(trim(coalesce(r->>'name','')), '') is not null;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;
revoke all on function public.sync_customer_names(jsonb)
  from public, anon;
grant execute on function public.sync_customer_names(jsonb)
  to authenticated;
