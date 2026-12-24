-- Synergy price protection, step 1 of 2 (additive only).
-- Run in Supabase Dashboard > SQL Editor.
-- This does NOT close public read yet: the site client switches to
-- these functions first (v333), gets verified in rep + share mode,
-- and only then step 2 revokes anon read on catalog_state.
-- The signing secret is generated inside the database and never
-- appears in this file or in the public repo.

create extension if not exists pgcrypto;

create schema if not exists private;
revoke all on schema private from anon, authenticated;

create table if not exists private.share_secret (
  id int primary key check (id = 1),
  secret text not null
);
insert into private.share_secret (id, secret)
values (1, encode(gen_random_bytes(32), 'hex'))
on conflict (id) do nothing;
revoke all on private.share_secret from anon, authenticated;

create table if not exists public.share_nonces (
  nonce text primary key,
  created_at timestamptz not null default now(),
  used_at timestamptz
);
alter table public.share_nonces enable row level security;
revoke all on public.share_nonces from anon, authenticated;

-- Admins may also read the catalog directly (admin.html path).
drop policy if exists "Admins can read catalog" on public.catalog_state;
create policy "Admins can read catalog"
  on public.catalog_state for select to authenticated
  using (exists (select 1 from public.catalog_admins a where a.user_id = auth.uid()));

create or replace function public.mint_share_link()
returns text
language plpgsql
security definer
set search_path = public, private, extensions
as $$
declare
  v_nonce text;
  v_secret text;
begin
  if not exists (select 1 from public.catalog_admins a where a.user_id = auth.uid()) then
    raise exception 'not admin';
  end if;
  v_nonce := encode(gen_random_bytes(12), 'hex');
  insert into public.share_nonces (nonce) values (v_nonce);
  select secret into v_secret from private.share_secret where id = 1;
  return v_nonce || '.' ||
    left(encode(hmac(v_nonce, v_secret, 'sha256'), 'hex'), 32);
end;
$$;
revoke all on function public.mint_share_link() from public, anon;
grant execute on function public.mint_share_link() to authenticated;

create or replace function public.get_catalog(p_token text default null)
returns table (payload jsonb, updated_at timestamptz)
language plpgsql
security definer
set search_path = public, private, extensions
as $$
declare
  v_nonce text;
  v_sig text;
  v_secret text;
  v_used timestamptz;
begin
  -- Rep/admin session: full catalog, no token needed.
  if auth.uid() is not null and exists (
    select 1 from public.catalog_admins a where a.user_id = auth.uid()
  ) then
    return query select c.payload, c.updated_at
      from public.catalog_state c where c.id = 'main';
    return;
  end if;

  -- Share link: valid signature + nonce minted by the rep button.
  if p_token is null or position('.' in p_token) = 0 then
    raise exception 'no access';
  end if;
  v_nonce := split_part(p_token, '.', 1);
  v_sig := split_part(p_token, '.', 2);
  select secret into v_secret from private.share_secret where id = 1;
  if v_sig <> left(encode(hmac(v_nonce, v_secret, 'sha256'), 'hex'), 32) then
    raise exception 'no access';
  end if;

  -- First use burns the nonce. A short grace window lets the same
  -- open session refetch (live sync); a refresh is already blocked
  -- by the site gate + per-device burn.
  update public.share_nonces
    set used_at = coalesce(used_at, now())
    where nonce = v_nonce
    returning used_at into v_used;
  if v_used is null or v_used < now() - interval '6 hours' then
    raise exception 'link expired';
  end if;

  return query select c.payload, c.updated_at
    from public.catalog_state c where c.id = 'main';
end;
$$;
revoke all on function public.get_catalog(text) from public;
grant execute on function public.get_catalog(text) to anon, authenticated;

-- Stamp-only check for live sync polling, same access rules,
-- never burns a fresh nonce.
create or replace function public.get_catalog_stamp(p_token text default null)
returns timestamptz
language plpgsql
security definer
set search_path = public, private, extensions
as $$
declare
  v_nonce text;
  v_sig text;
  v_secret text;
  v_used timestamptz;
begin
  if auth.uid() is not null and exists (
    select 1 from public.catalog_admins a where a.user_id = auth.uid()
  ) then
    return (select c.updated_at from public.catalog_state c where c.id = 'main');
  end if;
  if p_token is null or position('.' in p_token) = 0 then
    raise exception 'no access';
  end if;
  v_nonce := split_part(p_token, '.', 1);
  v_sig := split_part(p_token, '.', 2);
  select secret into v_secret from private.share_secret where id = 1;
  if v_sig <> left(encode(hmac(v_nonce, v_secret, 'sha256'), 'hex'), 32) then
    raise exception 'no access';
  end if;
  select used_at into v_used from public.share_nonces where nonce = v_nonce;
  if v_used is null or v_used < now() - interval '6 hours' then
    raise exception 'link expired';
  end if;
  return (select c.updated_at from public.catalog_state c where c.id = 'main');
end;
$$;
revoke all on function public.get_catalog_stamp(text) from public;
grant execute on function public.get_catalog_stamp(text) to anon, authenticated;
