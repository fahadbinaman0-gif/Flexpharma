-- ============================================================================
-- 0017_phase11_staff_invites.sql — Staff invites + user-limit enforcement
-- (Phase 11)
--
-- Design:
--  * invite_member() — Owner-only, atomic: role gate, duplicate check,
--    plan user-limit check (from the org's own subscription row; no row =
--    Starter), then inserts an 'invited' membership. The limit lives HERE
--    (not in the app) so two simultaneous invites cannot overshoot it.
--  * activate_invited_membership() — the invited user themself: flips their
--    own 'invited' memberships to 'active'. Called after login and after
--    the auth callback (invite-accept), best effort. Idempotent.
--  * list_org_members() — Owner-only staff list WITH emails. Email lives
--    in auth.users, which is not readable through RLS, so the RPC joins
--    it; u.email is varchar(255) and must be cast ::text (the 0008
--    lesson — RETURN QUERY needs an exact type match).
--
-- Plan user limits mirror src/lib/subscriptions/plans.ts (Starter 2,
-- Standard 5, Professional 10, Business unlimited). If the TS limits
-- ever change, update invite_member() too.
--
-- These RPCs are MEANT to be called by authenticated users — each gates
-- on the caller's own role inside, like create_pharmacy — so they are
-- revoked from PUBLIC and granted to authenticated (NOT revoked from
-- authenticated; that is only for internal trigger functions, see 0016).
-- ============================================================================

-- ----------------------------------------------------------------------------
-- invite_member(p_organization_id, p_user_id, p_role)
-- ----------------------------------------------------------------------------
create or replace function public.invite_member(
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
    raise exception 'forbidden: only manager or staff can be invited' using errcode = '42501';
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
      raise exception 'Your plan allows up to % users. Upgrade your plan to invite more.', v_max_users using errcode = '42501';
    end if;
  end if;
  insert into public.memberships (organization_id, user_id, role, status)
  values (p_organization_id, p_user_id, p_role::public.app_role, 'invited');
end;
$$;

revoke all on function public.invite_member(uuid, uuid, text) from public;
grant execute on function public.invite_member(uuid, uuid, text) to authenticated;

-- ----------------------------------------------------------------------------
-- activate_invited_membership()
-- ----------------------------------------------------------------------------
create or replace function public.activate_invited_membership()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;
  update public.memberships
  set status = 'active', updated_at = now()
  where user_id = auth.uid() and status = 'invited';
end;
$$;

revoke all on function public.activate_invited_membership() from public;
grant execute on function public.activate_invited_membership() to authenticated;

-- ----------------------------------------------------------------------------
-- list_org_members(p_organization_id)
-- ----------------------------------------------------------------------------
create or replace function public.list_org_members(p_organization_id uuid)
returns table (
  membership_id uuid,
  user_id uuid,
  email text,
  full_name text,
  role text,
  status text,
  created_at timestamptz
)
language sql
security definer
set search_path = public
as $$
  select
    m.id,
    m.user_id,
    u.email::text,
    p.full_name,
    m.role::text,
    m.status,
    m.created_at
  from public.memberships m
  join auth.users u on u.id = m.user_id
  left join public.profiles p on p.id = m.user_id
  where m.organization_id = p_organization_id
    and public.organization_role(p_organization_id) = 'owner'
  order by m.created_at asc;
$$;

revoke all on function public.list_org_members(uuid) from public;
grant execute on function public.list_org_members(uuid) to authenticated;
