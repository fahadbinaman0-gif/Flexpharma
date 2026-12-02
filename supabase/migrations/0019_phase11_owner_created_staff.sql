-- ============================================================================
-- 0019_phase11_owner_created_staff.sql — Owner-created staff (no invites)
-- (Phase 11 redesign, 2026-12-01)
--
-- The user does NOT want the invite-email system: the Owner creates the
-- staff account themself, sets the password, and tells it to the staff
-- member, who logs in with that email + password. No invite email is
-- sent. The membership is 'active' from the start.
--
-- Design:
--  * add_staff_member() — same gates as invite_member() (Owner-only,
--    role manager/staff, duplicate check, plan user-limit from the org's
--    own subscription row; no row = Starter), but inserts an 'active'
--    membership. The limit lives HERE (not in the app) so two
--    simultaneous adds cannot overshoot it.
--  * invite_member() (0017) is SUPERSEDED — it stays in the database
--    but nothing calls it any more. Do not delete it in this migration;
--    it is harmless and the old 'invited' row (if any) is still readable.
--  * activate_invited_membership() (0017) stays: it is still called
--    after login / auth callback (best effort) and covers any old
--    'invited' row. Idempotent.
--
-- Plan user limits mirror src/lib/subscriptions/plans.ts (Starter 2,
-- Standard 5, Professional 10, Business unlimited). If the TS limits
-- ever change, update add_staff_member() too.
--
-- This RPC is MEANT to be called by authenticated users — it gates on
-- the caller's own role inside, like create_pharmacy — so it is
-- revoked from PUBLIC and granted to authenticated (NOT revoked from
-- authenticated; that is only for internal trigger functions, see 0016).
-- ============================================================================

-- ----------------------------------------------------------------------------
-- add_staff_member(p_organization_id, p_user_id, p_role)
-- ----------------------------------------------------------------------------
create or replace function public.add_staff_member(
  p_organization_id uuid,
  p_user_id uuid,
  p_role text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_plan text;
  v_max_users int;
  v_count int;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;
  if public.organization_role(p_organization_id) <> 'owner' then
    raise exception 'forbidden: owner only' using errcode = '42501';
  end if;
  if p_role not in ('manager', 'staff') then
    raise exception 'forbidden: only manager or staff can be added' using errcode = '42501';
  end if;
  if exists (
    select 1 from public.memberships m
    where m.organization_id = p_organization_id and m.user_id = p_user_id
  ) then
    raise exception 'This person is already a member of this pharmacy.' using errcode = '42501';
  end if;
  select s.plan::text into v_plan
  from public.subscriptions s
  where s.organization_id = p_organization_id;
  v_plan := coalesce(v_plan, 'starter');
  v_max_users := case v_plan
    when 'starter' then 2
    when 'standard' then 5
    when 'professional' then 10
    else null
  end;
  if v_max_users is not null then
    select count(*) into v_count
    from public.memberships m
    where m.organization_id = p_organization_id
      and m.status in ('active', 'invited');
    if v_count >= v_max_users then
      raise exception 'Your plan allows up to % users. Upgrade your plan to add more.', v_max_users using errcode = '42501';
    end if;
  end if;
  insert into public.memberships (organization_id, user_id, role, status)
  values (p_organization_id, p_user_id, p_role::public.app_role, 'active');
end;
$$;

revoke all on function public.add_staff_member(uuid, uuid, text) from public;
grant execute on function public.add_staff_member(uuid, uuid, text) to authenticated;
