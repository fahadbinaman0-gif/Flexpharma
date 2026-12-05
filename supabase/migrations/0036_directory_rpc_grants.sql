-- Medicine Directory RPC grants (fix for 0035).
--
-- 0035 revoked EXECUTE from PUBLIC, but Supabase's default privileges
-- grant EXECUTE on new functions directly to anon, authenticated and
-- service_role, so revoking from PUBLIC alone left anon and
-- service_role able to call these read-only RPCs. The directory is an
-- in-app, signed-in feature: only the authenticated role may call
-- them. Revoke from each role explicitly (the repo's standing rule
-- for internal functions), keep the grant to authenticated.
-- Safe to re-run: REVOKE of a missing privilege is a no-op.

revoke execute on function public.directory_counts() from anon, service_role;
revoke execute on function public.directory_brands(text, text, text, text, text, integer, integer) from anon, service_role;
revoke execute on function public.directory_generics(text, text, integer, integer) from anon, service_role;
revoke execute on function public.directory_companies(text, text, integer, integer) from anon, service_role;
revoke execute on function public.directory_forms() from anon, service_role;
revoke execute on function public.directory_company_stats(text) from anon, service_role;
revoke execute on function public.directory_generic_brands(text, text, text, text, integer, integer) from anon, service_role;
revoke execute on function public.directory_generic_filters(text) from anon, service_role;
revoke execute on function public.directory_brand_variants(text) from anon, service_role;
