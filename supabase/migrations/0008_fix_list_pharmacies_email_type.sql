-- ---------------------------------------------------------------------------
-- pharmacyos bd — migration 0008: fix list_pharmacies() type mismatch
-- (developer panel, step 3 fix — found during live verification 2026-11-29)
-- ---------------------------------------------------------------------------
-- The bug: list_pharmacies() (migration 0004) declared owner_email as
-- text, but auth.users.email is character varying(255). A plain SELECT
-- does not care, and CREATE FUNCTION does not check the body, so the
-- migration ran "Success" — but every real call failed at RETURN QUERY
-- with:
--
--   ERROR 42804: structure of query does not match function result type
--   DETAIL: Returned type character varying(255) does not match
--   expected type text in column 7.
--
-- That is why the Developer Panel /admin/pharmacies page showed
-- "This page couldn't load" even though the underlying query returns
-- rows fine and the admin check passes. It was never caught before
-- because list_pharmacies() had never been called with a real admin
-- session: the Step 3 live test only proved the 42501 gate from the
-- SQL Editor, and the page itself was never opened by an admin.
--
-- The fix: cast the email to text in the query. (The SQL-language
-- functions list_subscriptions() / list_subscription_payments() do
-- not need this — SQL functions coerce varchar to text automatically;
-- only PL/pgSQL RETURN QUERY is strict.)
--
-- Nothing else changes: same signature, same admin gate, same rows.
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
      u.email::text,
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
  'All pharmacies with owner and size for the Developer Panel list. Admin-only: raises forbidden unless the caller is a platform admin. (0008: owner_email cast to text — auth.users.email is varchar(255).)';

revoke all on function public.list_pharmacies() from public;
grant execute on function public.list_pharmacies() to authenticated;
