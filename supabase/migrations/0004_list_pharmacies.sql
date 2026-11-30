-- ---------------------------------------------------------------------------
-- pharmacyos bd — migration 0004: pharmacy list for the developer panel
-- (developer panel, step 3)
-- ---------------------------------------------------------------------------
-- The Developer Panel pharmacy list shows every pharmacy on the platform
-- with its owner and size. Those rows belong to many tenants, so a normal
-- RLS-scoped query cannot produce them — this SECURITY DEFINER function
-- does, and the admin check MUST stay inside it: it raises "forbidden"
-- unless the caller has a row in platform_admins (migration 0002).
-- Never remove that check, and never grant this function to a role
-- other than authenticated.
--
-- What is deliberately NOT here: plan and subscription status. There is
-- no subscriptions table yet (subscriptions arrive in Step 4, billing in
-- Phase 8). The list shows no plan or status column at all rather than
-- an invented one.
-- ---------------------------------------------------------------------------

create or replace function public.list_pharmacies()
returns table (
  organization_id uuid,
  pharmacy_name text,
  phone text,
  address text,
  created_at timestamptz,
  owner_name text,
  owner_email text,
  branch_count bigint,
  member_count bigint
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
      o.id,
      o.name,
      o.phone,
      o.address,
      o.created_at,
      p.full_name,
      u.email,
      (select count(*) from public.branches b where b.organization_id = o.id),
      (select count(*) from public.memberships m where m.organization_id = o.id)
    from public.organizations o
    left join public.memberships om
      on om.organization_id = o.id
      and om.role = 'owner'
      and om.status = 'active'
    left join public.profiles p
      on p.id = om.user_id
    left join auth.users u
      on u.id = om.user_id
    order by o.created_at desc;
end;
$$;

comment on function public.list_pharmacies() is
  'All pharmacies with owner and size for the Developer Panel list. Admin-only: raises forbidden unless the caller is a platform admin.';

revoke all on function public.list_pharmacies() from public;
grant execute on function public.list_pharmacies() to authenticated;
