-- v537 URGENT fix after v536 SQL ran: fake inserts are
-- rejected, but real customer orders were too, for two
-- reasons: (1) the permanent link already in customers'
-- hands was minted before the server secret existed, so
-- its signature never matches private.share_secret;
-- (2) submit_order read the sealed camouflage level of
-- each product (blank, price 0, hidden=true) instead of
-- the real fields sealed in realV322 (v322).
-- Fix: one private.share_token_ok() used by get_catalog,
-- get_catalog_stamp and submit_order. It accepts a valid
-- server-minted token OR the exact current permanent
-- link, matched by its SHA-256 hash only (the link itself
-- is not in this file/repo). submit_order unwraps
-- realV322. No orders touched, link stays permanent.
-- Run once in Supabase SQL Editor. Idempotent.

create extension if not exists pgcrypto;
create schema if not exists private;
revoke all on schema private from anon, authenticated;

create table if not exists private.legacy_share_token_hashes (
  token_hash text primary key,
  note text
);
revoke all on private.legacy_share_token_hashes from anon, authenticated;
insert into private.legacy_share_token_hashes (token_hash, note)
values ('515137c8b295cd28f35b6a5fff2a020777778dd8ef59d76620cc55471c39f9d5',
        'current permanent link in customers hands, pre-secret signature')
on conflict (token_hash) do nothing;

create or replace function private.share_token_ok(p_token text)
returns boolean
language plpgsql security definer
set search_path = public, private, extensions
as $$
declare v_nonce text; v_sig text; v_secret text;
begin
  if p_token is null or position('.' in p_token) = 0 then
    return false;
  end if;
  if exists (select 1 from private.legacy_share_token_hashes h
             where h.token_hash = encode(digest(p_token, 'sha256'), 'hex')) then
    return true;
  end if;
  v_nonce := split_part(p_token, '.', 1);
  v_sig := split_part(p_token, '.', 2);
  select secret into v_secret from private.share_secret where id = 1;
  return v_secret is not null
     and v_sig = left(encode(hmac(v_nonce, v_secret, 'sha256'), 'hex'), 32)
     and exists (select 1 from public.share_nonces n where n.nonce = v_nonce);
end;
$$;
revoke all on function private.share_token_ok(text) from public, anon, authenticated;

create or replace function public.get_catalog(p_token text default null)
returns table (payload jsonb, updated_at timestamptz)
language plpgsql security definer
set search_path = public, private, extensions
as $$
declare v_nonce text; v_sig text; v_secret text;
begin
  if auth.uid() is not null and exists (
    select 1 from public.catalog_admins a where a.user_id = auth.uid()
  ) then
    return query select c.payload, c.updated_at
      from public.catalog_state c where c.id = 'main';
    return;
  end if;
  if not private.share_token_ok(p_token) then
    raise exception 'no access';
  end if;
  -- Permanent: record first use only, never expire/burn.
  v_nonce := split_part(p_token, '.', 1);
  update public.share_nonces
    set used_at = coalesce(used_at, now())
    where nonce = v_nonce;
  return query select c.payload, c.updated_at
    from public.catalog_state c where c.id = 'main';
end;
$$;
revoke all on function public.get_catalog(text) from public;
grant execute on function public.get_catalog(text) to anon, authenticated;

create or replace function public.get_catalog_stamp(p_token text default null)
returns timestamptz
language plpgsql security definer
set search_path = public, private, extensions
as $$
declare v_nonce text; v_sig text; v_secret text;
begin
  if auth.uid() is not null and exists (
    select 1 from public.catalog_admins a where a.user_id = auth.uid()
  ) then
    return (select c.updated_at from public.catalog_state c where c.id = 'main');
  end if;
  if not private.share_token_ok(p_token) then
    raise exception 'no access';
  end if;
  return (select c.updated_at from public.catalog_state c where c.id = 'main');
end;
$$;
revoke all on function public.get_catalog_stamp(text) from public;
grant execute on function public.get_catalog_stamp(text) to anon, authenticated;

create or replace function public.submit_order(p_token text, p_row jsonb)
returns text
language plpgsql security definer
set search_path = public, private, extensions
as $$
declare
  v_nonce text; v_sig text; v_secret text;
  v_catalog jsonb; v_rate numeric;
  v_line jsonb; v_prod jsonb;
  v_qty numeric; v_unit numeric; v_box_qty int; v_box_usd numeric;
  v_line_usd numeric; v_sum numeric := 0;
  v_name text; v_id text;
begin
  -- 1) Authorization: admin session OR valid permanent share token.
  if not (auth.uid() is not null and exists (
    select 1 from public.catalog_admins a where a.user_id = auth.uid()
  )) then
    if not private.share_token_ok(p_token) then
      raise exception 'no access';
    end if;
  end if;

  v_id := p_row->>'id';
  v_name := nullif(btrim(coalesce(p_row->>'customer_name','')), '');
  if v_id is null or length(v_id) > 80 or v_name is null then
    raise exception 'bad order';
  end if;
  -- Idempotent retry: same id already saved = success.
  if exists (select 1 from public.orders o where o.id = v_id) then
    return v_id;
  end if;
  -- Rate limit: max 5 orders/hour per customer name.
  if (select count(*) from public.orders o
      where o.customer_name = v_name
        and o.created_at > now() - interval '1 hour') >= 5 then
    raise exception 'rate limit';
  end if;
  if jsonb_typeof(p_row->'lines') <> 'array'
     or jsonb_array_length(p_row->'lines') not between 1 and 500 then
    raise exception 'bad lines';
  end if;

  select payload into v_catalog from public.catalog_state where id = 'main';
  v_rate := coalesce((v_catalog->>'exchangeRate')::numeric, 0);

  -- 2) Recompute every line from the live catalog.
  for v_line in select * from jsonb_array_elements(p_row->'lines') loop
    -- v537: cloud products are sealed (v322): top level is
    -- camouflage (blank, price 0, hidden); real name/price/
    -- hidden live in realV322. Read the real level.
    select coalesce(p->'realV322', p) into v_prod
    from jsonb_array_elements(v_catalog->'products') p
    where p->>'id' = v_line->>'id' limit 1;
    if v_prod is null or coalesce((v_prod->>'isHidden')::boolean, false) then
      raise exception 'unknown or hidden item';
    end if;
    v_qty := (v_line->>'qty')::numeric;
    v_unit := coalesce((v_prod->>'unitPriceUSD')::numeric, 0);
    if v_qty is null or v_qty <= 0 or v_qty > 100000 then
      raise exception 'bad qty';
    end if;
    if abs(coalesce((v_line->>'unitPriceUSD')::numeric, -1) - v_unit) > 0.0001 then
      raise exception 'price mismatch';
    end if;
    v_box_qty := greatest(coalesce((v_line->>'boxQty')::int, 1), 1);
    v_box_usd := case
      when coalesce((v_prod->>'customBoxPriceUSD')::numeric, 0) > 0
        then (v_prod->>'customBoxPriceUSD')::numeric
      else v_box_qty * v_unit end;
    if v_box_qty > 1 then
      v_line_usd := floor(v_qty / v_box_qty) * v_box_usd
                  + (v_qty - floor(v_qty / v_box_qty) * v_box_qty) * v_unit;
    else
      v_line_usd := v_qty * v_unit;
    end if;
    if abs(coalesce((v_line->>'lineUSD')::numeric, -1) - v_line_usd) > 0.02 then
      raise exception 'line total mismatch';
    end if;
    v_sum := v_sum + v_line_usd;
  end loop;
  if abs(coalesce((p_row->>'total_usd')::numeric, -1) - v_sum) > 0.02 then
    raise exception 'total mismatch';
  end if;
  if v_rate > 0 and abs(coalesce((p_row->>'exchange_rate')::numeric, -1) - v_rate) > 0.01 then
    raise exception 'rate mismatch';
  end if;

  insert into public.orders
    (id, created_at, customer_name, customer_phone, notes, lines,
     total_usd, total_syp, exchange_rate, source, deleted, updated_at)
  values
    (v_id, now(), v_name,
     nullif(left(coalesce(p_row->>'customer_phone',''), 40), ''),
     nullif(left(coalesce(p_row->>'notes',''), 500), ''),
     p_row->'lines',
     round(v_sum, 2),
     round(v_sum * nullif(v_rate, 0)),
     nullif(v_rate, 0),
     'storefront', false, now())
  on conflict (id) do nothing;
  return v_id;
end;
$$;

revoke all on function public.submit_order(text, jsonb) from public;
grant execute on function public.submit_order(text, jsonb) to anon, authenticated;
