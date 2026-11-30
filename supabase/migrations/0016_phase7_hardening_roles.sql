-- ---------------------------------------------------------------------------
-- pharmacyos bd — migration 0016: phase 7 hardening, part 2
-- ---------------------------------------------------------------------------
-- Migration 0015 revoked EXECUTE on the six internal trigger functions
-- from PUBLIC — but a live check showed they were STILL executable by
-- anon/authenticated. Root cause: this Supabase project grants EXECUTE
-- on every new function in the public schema to anon, authenticated
-- and service_role by default (default privileges), so removing the
-- PUBLIC entry alone changed nothing. The access list proved it:
--   {postgres=X/postgres, anon=X/postgres, authenticated=X/postgres,
--    service_role=X/postgres}
-- This migration revokes from each role explicitly.
--
-- Why this is safe: PostgreSQL checks EXECUTE privilege on a trigger
-- function when the trigger is CREATED, not when it fires — revoking
-- does not stop the triggers from running. Verified live after this
-- migration by editing a medicine (set_updated_at), adding a batch
-- (check_batch_org_match + apply_stock_movement) and seeding demo data.
--
-- NOTE for future migrations: any internal-only function created in
-- the public schema needs this same explicit revoke from anon,
-- authenticated and service_role — "revoke from public" is NOT enough
-- in this project.
-- ---------------------------------------------------------------------------

revoke all on function public.set_updated_at() from anon, authenticated, service_role;
revoke all on function public.handle_new_user() from anon, authenticated, service_role;
revoke all on function public.check_batch_org_match() from anon, authenticated, service_role;
revoke all on function public.apply_stock_movement() from anon, authenticated, service_role;
revoke all on function public.forbid_movement_change() from anon, authenticated, service_role;
revoke all on function public.create_trial_subscription() from anon, authenticated, service_role;
