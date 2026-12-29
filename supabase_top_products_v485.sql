-- v485 owner 2026-12-29 «1 فنذ»: «الأكثر طلبًا» from ALL shops'
-- orders, not the customer's device. Returns ONLY ranked product
-- ids — no customer names, no values, no amounts. Orders table
-- stays unreadable to anon; this security-definer aggregate is
-- the single safe path. Run once in Supabase SQL Editor.

create or replace function public.get_top_products()
returns table (product_id text)
language sql security definer stable
set search_path = public
as $$
  select line->>'id' as product_id
  from public.orders o,
       jsonb_array_elements(o.lines) as line
  where o.deleted = false
    and o.id not like 'test-%'
    and coalesce(line->>'id','') <> ''
  group by line->>'id'
  order by count(distinct o.id) desc, max(o.created_at) desc
  limit 30;
$$;
revoke all on function public.get_top_products() from public;
grant execute on function public.get_top_products()
  to anon, authenticated;
