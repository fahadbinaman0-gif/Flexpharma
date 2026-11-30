-- ---------------------------------------------------------------------------
-- pharmacyos bd — migration 0015: phase 7 hardening
-- ---------------------------------------------------------------------------
-- Revoke EXECUTE on internal trigger functions from everyone except
-- their owner (postgres). These functions are only ever invoked by
-- triggers; they must never be callable directly through PostgREST:
--
--   * set_updated_at            — updated_at maintenance trigger
--   * handle_new_user           — auth.users insert trigger (profile)
--   * check_batch_org_match     — batch/org consistency trigger
--   * apply_stock_movement      — stock ledger trigger
--   * forbid_movement_change    — append-only ledger guard trigger
--   * create_trial_subscription — organizations insert trigger
--
-- Why this is safe: PostgreSQL checks EXECUTE privilege on a trigger
-- function when the trigger is CREATED, not when it fires — revoking
-- from public does not stop the triggers from running. The live test
-- after this migration proves it (edit a medicine, add a batch,
-- adjust stock). The three RLS helper functions (is_organization_member,
-- organization_role, is_platform_admin) are deliberately NOT revoked:
-- RLS policies call them, and they only ever report the caller's own
-- membership/role, never anyone else's.
-- ---------------------------------------------------------------------------

revoke all on function public.set_updated_at() from public;
revoke all on function public.handle_new_user() from public;
revoke all on function public.check_batch_org_match() from public;
revoke all on function public.apply_stock_movement() from public;
revoke all on function public.forbid_movement_change() from public;
revoke all on function public.create_trial_subscription() from public;
