-- ---------------------------------------------------------------------------
-- pharmacyos bd — migration 0003: platform overview aggregates
-- (developer panel, step 2)
-- ---------------------------------------------------------------------------
-- The Developer Panel overview shows platform-wide totals: how many
-- pharmacies, branches, users and memberships exist. Those numbers live
-- in many tenants' rows, so a normal RLS-scoped query cannot produce
-- them — this SECURITY DEFINER function does, and the admin check MUST
-- stay inside it: it raises "forbidden" unless the caller has a row in
-- platform_admins (migration 0002). Never remove that check, and never
-- grant this function to a role other than authenticated.
--
-- What is deliberately NOT here: subscription and revenue totals.
-- There is no subscriptions table yet (subscriptions arrive in Step 4,
-- and billing itself in Phase 8). The overview must show no subscription
-- or revenue number at all rather than an invented one.
-- ---------------------------------------------------------------------------

create or replace function public.platform_overview()
returns table (
  total_pharmacies bigint,
  total_branches bigint,
  total_users bigint,
  total_memberships bigint
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_platform_admin() then
    raise exception 'forbidden: platform admin only' using errcode = '42501';
  end if;
  return query
    select
      (select count(*) from public.organizations),
      (select count(*) from public.branches),
      (select count(*) from auth.users),
      (select count(*) from public.memberships);
end;
$$;

comment on function public.platform_overview() is
  'Platform-wide totals for the Developer Panel overview. Admin-only: raises forbidden unless the caller is a platform admin.';

revoke all on function public.platform_overview() from public;
grant execute on function public.platform_overview() to authenticated;
