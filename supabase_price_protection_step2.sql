-- Synergy price protection, step 2 of 2.
-- Run ONLY after v333 client is live and verified (rep mode opens,
-- server-minted share link opens). Closes public read: catalog is
-- reachable only through get_catalog() (admin session or minted
-- share token) or direct select by a catalog admin.

drop policy if exists "Public can read catalog" on public.catalog_state;
revoke select on public.catalog_state from anon;
