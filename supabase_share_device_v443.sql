-- v443 owner 2026-12-25 «الكل»: share link stays alive on the
-- SAME device across refresh/close, no time expiry; burns on
-- another device or after order sent (client clears claim).
-- Run once in Supabase Dashboard > SQL Editor. Client sends
-- token as nonce.sig.deviceHash (old functions ignored part 3).
alter table public.share_nonces
  add column if not exists device_hash text;

create or replace function public.get_catalog(p_token text default null)
returns table (payload jsonb, updated_at timestamptz)
language plpgsql security definer
set search_path = public, private, extensions
as $$
declare v_nonce text; v_sig text; v_dev text; v_secret text;
  v_claim text;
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
  v_dev := nullif(split_part(p_token, '.', 3), '');
  select secret into v_secret from private.share_secret where id = 1;
  if v_sig <> left(encode(hmac(v_nonce, v_secret, 'sha256'), 'hex'), 32) then
    raise exception 'no access';
  end if;
  update public.share_nonces
    set used_at = coalesce(used_at, now()),
        device_hash = coalesce(device_hash, v_dev)
    where nonce = v_nonce
    returning device_hash into v_claim;
  if v_claim is null and v_dev is null then
    raise exception 'link expired';
  end if;
  if v_dev is not null and v_claim is distinct from v_dev then
    raise exception 'link used on another device';
  end if;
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
declare v_nonce text; v_sig text; v_dev text; v_secret text;
  v_claim text;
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
  v_dev := nullif(split_part(p_token, '.', 3), '');
  select secret into v_secret from private.share_secret where id = 1;
  if v_sig <> left(encode(hmac(v_nonce, v_secret, 'sha256'), 'hex'), 32) then
    raise exception 'no access';
  end if;
  select device_hash into v_claim from public.share_nonces
    where nonce = v_nonce;
  if not found then raise exception 'link expired'; end if;
  if v_claim is not null and v_dev is distinct from v_claim then
    raise exception 'link used on another device';
  end if;
  return (select c.updated_at from public.catalog_state c where c.id = 'main');
end;
$$;
revoke all on function public.get_catalog_stamp(text) from public;
grant execute on function public.get_catalog_stamp(text) to anon, authenticated;
