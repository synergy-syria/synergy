-- v483 owner 2026-12-29 «خلص الغي المؤقت رابط خلي داىم»:
-- the share link is PERMANENT. No time expiry, no burn on
-- refresh/leave/order-sent, no device claim — the same
-- minted link opens the catalog on any device forever.
-- Run once in Supabase Dashboard > SQL Editor. This
-- replaces both the v333 6-hour burn and the (never-run)
-- v443 device-claim functions. Gate unchanged: no rep
-- session and no valid share token = no catalog.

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
  if p_token is null or position('.' in p_token) = 0 then
    raise exception 'no access';
  end if;
  v_nonce := split_part(p_token, '.', 1);
  v_sig := split_part(p_token, '.', 2);
  select secret into v_secret from private.share_secret where id = 1;
  if v_sig <> left(encode(hmac(v_nonce, v_secret, 'sha256'), 'hex'), 32) then
    raise exception 'no access';
  end if;
  if not exists (
    select 1 from public.share_nonces n where n.nonce = v_nonce
  ) then
    raise exception 'no access';
  end if;
  -- Permanent: record first use only, never expire/burn.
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
  if p_token is null or position('.' in p_token) = 0 then
    raise exception 'no access';
  end if;
  v_nonce := split_part(p_token, '.', 1);
  v_sig := split_part(p_token, '.', 2);
  select secret into v_secret from private.share_secret where id = 1;
  if v_sig <> left(encode(hmac(v_nonce, v_secret, 'sha256'), 'hex'), 32) then
    raise exception 'no access';
  end if;
  if not exists (
    select 1 from public.share_nonces n where n.nonce = v_nonce
  ) then
    raise exception 'no access';
  end if;
  return (select c.updated_at from public.catalog_state c where c.id = 'main');
end;
$$;
revoke all on function public.get_catalog_stamp(text) from public;
grant execute on function public.get_catalog_stamp(text) to anon, authenticated;
