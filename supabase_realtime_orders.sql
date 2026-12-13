-- Synergy Catalog: enable Supabase Realtime for order sync
-- Run once in Supabase Dashboard > SQL Editor.
--
-- The storefront rep mode subscribes to Postgres changes on
-- public.orders over a raw Phoenix websocket (no supabase-js),
-- authenticated with the admin's JWT. Realtime authorizes each
-- change against row level security using that JWT, so only
-- authenticated admins listed in public.catalog_admins receive
-- order rows. Anon has no select policy on public.orders (see
-- supabase_orders_setup.sql) and receives nothing, even though
-- the websocket URL itself carries only the publishable key.
--
-- This file only adds the table to the realtime publication;
-- it does not change any policy, grant, or table data.
-- Idempotent: safe to run more than once.

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'orders'
  ) then
    alter publication supabase_realtime add table public.orders;
  end if;
end $$;

-- Verify (should return one row: public.orders):
-- select schemaname, tablename
-- from pg_publication_tables
-- where pubname = 'supabase_realtime'
--   and schemaname = 'public'
--   and tablename = 'orders';
