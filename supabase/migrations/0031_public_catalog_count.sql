-- Flexpharma — Migration 0031: public catalog count for the landing page
--
-- The landing page is public (no sign-in), so it cannot use
-- getCatalogStats() — that helper requires a membership, and the
-- catalog_stats RPC is granted to authenticated users only
-- (migration 0030 revoked anon). The landing page used to hardcode
-- "51,695" in two places, which goes stale the moment the catalog
-- grows. This RPC returns just the total row count of the global
-- medicine_catalog table — public CC BY 4.0 reference data, no
-- tenant data of any kind — so anonymous callers may use it.
--
-- SECURITY DEFINER, pinned search_path, explicit per-role revokes
-- (the Supabase default privileges grant EXECUTE to anon /
-- authenticated / service_role on every new function — see
-- migrations 0016 and 0030), then a deliberate grant to anon and
-- authenticated. No parameters, no writes, STABLE.

create or replace function public.public_catalog_count()
returns bigint
language sql
security definer
set search_path = public
stable
as $$
  select count(*) from public.medicine_catalog;
$$;

revoke all on function public.public_catalog_count() from public;
revoke all on function public.public_catalog_count() from anon, authenticated, service_role;
grant execute on function public.public_catalog_count() to anon, authenticated;
