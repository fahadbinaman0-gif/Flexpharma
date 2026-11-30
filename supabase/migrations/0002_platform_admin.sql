-- ---------------------------------------------------------------------------
-- PharmacyOS BD — Migration 0002: platform admins (Developer Panel, Step 1)
-- ---------------------------------------------------------------------------
-- The Developer Panel is the PLATFORM admin area: it manages the SaaS
-- itself (all pharmacies, subscriptions, payments), not one pharmacy.
-- It is a separate concern from the pharmacy roles (owner/manager/staff):
-- a pharmacy Owner is an admin of their own pharmacy only and must
-- NEVER see other pharmacies. Only a platform admin may.
--
-- Access model (fail-closed, no public bootstrap endpoint):
--   * `platform_admins` holds one row per platform admin (auth user id).
--   * The FIRST admin row is created once by the project owner in the
--     Supabase SQL Editor:
--       insert into public.platform_admins (user_id)
--       select id from auth.users where email = 'fahadbinaman0@gmail.com';
--     There is deliberately NO public "claim admin" endpoint or RPC —
--     whoever registered first must not be able to claim the panel.
--   * Later admins are granted only by an existing platform admin
--     (Step 5 UI, or the same SQL with a different email).
--   * `is_platform_admin()` is the single RLS helper. Server code
--     enforces it again via requirePlatformAdmin() before any admin
--     page or action renders — RLS is the final safety net, not the
--     only check.
--   * Platform-admin reads across tenants (overview counts, pharmacy
--     list) arrive in Steps 2–3 as SECURITY DEFINER aggregate
--     functions that check is_platform_admin() inside. This migration
--     grants NO cross-tenant table access.
-- ---------------------------------------------------------------------------

-- ---------------------------------------------------------------------------
-- Table
-- ---------------------------------------------------------------------------
create table if not exists public.platform_admins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users (id) on delete cascade,
  granted_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

comment on table public.platform_admins is
  'Platform (SaaS) administrators for the Developer Panel. One row per admin. '
  'Separate from pharmacy memberships: a pharmacy Owner is NOT a platform admin.';

create index if not exists idx_platform_admins_user_id
  on public.platform_admins (user_id);

-- ---------------------------------------------------------------------------
-- Helper: is the signed-in user a platform admin?
-- ---------------------------------------------------------------------------
create or replace function public.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.platform_admins a
    where a.user_id = auth.uid()
  );
$$;

revoke all on function public.is_platform_admin() from public;
grant execute on function public.is_platform_admin() to authenticated;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.platform_admins enable row level security;

-- Admins can list the admin roster (needed by the guard + Step 5 UI).
drop policy if exists "platform_admins_select_admin" on public.platform_admins;
create policy "platform_admins_select_admin" on public.platform_admins
  for select to authenticated
  using (public.is_platform_admin());

-- Only an existing admin can grant another admin. There is no public
-- insert path: a non-admin's insert is rejected by this policy.
drop policy if exists "platform_admins_insert_admin" on public.platform_admins;
create policy "platform_admins_insert_admin" on public.platform_admins
  for insert to authenticated
  with check (public.is_platform_admin());

-- Only an existing admin can revoke an admin. No update policy:
-- the row has nothing editable (grants are revoked by delete).
drop policy if exists "platform_admins_delete_admin" on public.platform_admins;
create policy "platform_admins_delete_admin" on public.platform_admins
  for delete to authenticated
  using (public.is_platform_admin());
