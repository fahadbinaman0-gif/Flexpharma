-- PharmacyOS BD — Phase 2 migration 0001
-- Organizations, branches, profiles, memberships + Row Level Security.
--
-- HOW TO APPLY (no live project exists yet — see README.md):
--   Option A (Supabase dashboard): open the SQL Editor, paste this file, Run.
--   Option B (Supabase CLI):  supabase link --project-ref <ref>
--                             supabase db push
-- The migration is idempotent for fresh projects: it uses
-- CREATE TABLE IF NOT EXISTS / CREATE POLICY only after DROP POLICY IF EXISTS.
--
-- SECURITY MODEL (Phase 0 §5):
--   * Every tenant table carries organization_id (profiles is keyed by user).
--   * RLS is enabled on every tenant table; policies allow a row only when
--     the signed-in user has an ACTIVE membership in that row's organization.
--   * Membership lookups inside policies go through SECURITY DEFINER helper
--     functions, so policies never recurse into the memberships table's own RLS.
--   * The browser never decides organization_id: server code resolves the
--     user's organization from their membership, and the onboarding RPC
--     (create_pharmacy) runs as SECURITY DEFINER so the first Owner
--     membership can be created without a chicken-and-egg RLS problem.
--   * Money is NUMERIC — no money columns exist yet in Phase 2.

-- ---------------------------------------------------------------------------
-- Extensions / types
-- ---------------------------------------------------------------------------
create extension if not exists "pgcrypto";

do $$ begin
  create type public.app_role as enum ('owner', 'manager', 'staff');
exception when duplicate_object then null;
end $$;

-- ---------------------------------------------------------------------------
-- Helper: updated_at maintenance
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null,
  phone text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text not null check (phone ~ '^(\+8801|01)[3-9][0-9]{8}$'),
  address text not null,
  status text not null default 'active'
    check (status in ('active', 'suspended', 'closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.branches (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  name text not null,
  address text,
  phone text check (phone is null or phone ~ '^(\+8801|01)[3-9][0-9]{8}$'),
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.memberships (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.app_role not null default 'staff',
  status text not null default 'active'
    check (status in ('active', 'invited', 'disabled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- One membership per user per organization: registration / onboarding
  -- can never create a duplicate membership for the same pharmacy.
  constraint memberships_organization_user_unique unique (organization_id, user_id)
);

-- ---------------------------------------------------------------------------
-- Indexes
-- ---------------------------------------------------------------------------
create index if not exists idx_branches_organization_id
  on public.branches (organization_id);
create index if not exists idx_memberships_organization_id
  on public.memberships (organization_id);
create index if not exists idx_memberships_user_id
  on public.memberships (user_id);
-- Exactly one default branch per organization.
create unique index if not exists idx_branches_one_default_per_org
  on public.branches (organization_id) where is_default;

-- ---------------------------------------------------------------------------
-- updated_at triggers
-- ---------------------------------------------------------------------------
drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

drop trigger if exists trg_organizations_updated_at on public.organizations;
create trigger trg_organizations_updated_at
  before update on public.organizations
  for each row execute function public.set_updated_at();

drop trigger if exists trg_branches_updated_at on public.branches;
create trigger trg_branches_updated_at
  before update on public.branches
  for each row execute function public.set_updated_at();

drop trigger if exists trg_memberships_updated_at on public.memberships;
create trigger trg_memberships_updated_at
  before update on public.memberships
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- SECURITY DEFINER helpers (bypass RLS internally; used by policies)
-- ---------------------------------------------------------------------------
create or replace function public.is_organization_member(p_organization_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.memberships m
    where m.organization_id = p_organization_id
      and m.user_id = auth.uid()
      and m.status = 'active'
  );
$$;

create or replace function public.organization_role(p_organization_id uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select m.role::text from public.memberships m
  where m.organization_id = p_organization_id
    and m.user_id = auth.uid()
    and m.status = 'active'
  limit 1;
$$;

revoke all on function public.is_organization_member(uuid) from public;
grant execute on function public.is_organization_member(uuid) to authenticated;
revoke all on function public.organization_role(uuid) from public;
grant execute on function public.organization_role(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.organizations enable row level security;
alter table public.branches enable row level security;
alter table public.memberships enable row level security;

-- profiles: a user reads/updates only their own profile.
-- (Fellow members' names are shown via memberships + the service-role
--  admin client in later phases, never by weakening this policy.)
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles
  for select to authenticated using (id = auth.uid());
drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update to authenticated using (id = auth.uid());
drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own" on public.profiles
  for insert to authenticated with check (id = auth.uid());

-- organizations: readable only by active members; any signed-in user may
-- create one (the onboarding RPC creates the Owner membership with it);
-- only an Owner may update it. No delete policy: organizations are
-- closed (status), never deleted.
drop policy if exists "organizations_select_members" on public.organizations;
create policy "organizations_select_members" on public.organizations
  for select to authenticated using (public.is_organization_member(id));
drop policy if exists "organizations_insert_authenticated" on public.organizations;
create policy "organizations_insert_authenticated" on public.organizations
  for insert to authenticated with check (true);
drop policy if exists "organizations_update_owner" on public.organizations;
create policy "organizations_update_owner" on public.organizations
  for update to authenticated
  using (public.organization_role(id) = 'owner')
  with check (public.organization_role(id) = 'owner');

-- branches: readable by active members; writable by Owner / Manager.
drop policy if exists "branches_select_members" on public.branches;
create policy "branches_select_members" on public.branches
  for select to authenticated
  using (public.is_organization_member(organization_id));
drop policy if exists "branches_insert_owner_manager" on public.branches;
create policy "branches_insert_owner_manager" on public.branches
  for insert to authenticated
  with check (public.organization_role(organization_id) in ('owner', 'manager'));
drop policy if exists "branches_update_owner_manager" on public.branches;
create policy "branches_update_owner_manager" on public.branches
  for update to authenticated
  using (public.organization_role(organization_id) in ('owner', 'manager'))
  with check (public.organization_role(organization_id) in ('owner', 'manager'));

-- memberships: readable by the member themself or any active member of the
-- same organization; only an Owner may add or change memberships
-- (the first Owner membership is created by the SECURITY DEFINER
-- create_pharmacy function below, which bypasses RLS).
-- No delete policy: memberships are disabled (status), never deleted.
drop policy if exists "memberships_select_self_or_members" on public.memberships;
create policy "memberships_select_self_or_members" on public.memberships
  for select to authenticated
  using (
    user_id = auth.uid()
    or public.is_organization_member(organization_id)
  );
drop policy if exists "memberships_insert_owner" on public.memberships;
create policy "memberships_insert_owner" on public.memberships
  for insert to authenticated
  with check (public.organization_role(organization_id) = 'owner');
drop policy if exists "memberships_update_owner" on public.memberships;
create policy "memberships_update_owner" on public.memberships
  for update to authenticated
  using (public.organization_role(organization_id) = 'owner')
  with check (public.organization_role(organization_id) = 'owner');

-- ---------------------------------------------------------------------------
-- Auth trigger: create a profile row for every new Supabase Auth user.
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, phone)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', 'Pharmacy user'),
    new.raw_user_meta_data ->> 'phone'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Onboarding RPC: create organization + default branch + Owner membership
-- in ONE transaction. Called by the server action (never by the browser
-- directly with a trusted organization_id — the server resolves the user
-- from their session and this function uses auth.uid()).
--
-- The UNIQUE(organization_id, user_id) constraint on memberships means a
-- retried call for the same organization can never create a duplicate
-- membership; the app additionally checks for an existing membership
-- before calling this, so a normal onboarding retry lands on the
-- dashboard instead of creating a second pharmacy.
-- ---------------------------------------------------------------------------
create or replace function public.create_pharmacy(
  p_name text,
  p_phone text,
  p_address text,
  p_branch_name text,
  p_branch_address text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_organization_id uuid;
begin
  if v_user_id is null then
    raise exception 'Not authenticated';
  end if;
  if p_name is null or btrim(p_name) = '' then
    raise exception 'Pharmacy name is required';
  end if;
  if p_phone is null or p_phone !~ '^(\+8801|01)[3-9][0-9]{8}$' then
    raise exception 'Enter a valid Bangladesh mobile number';
  end if;
  if p_address is null or btrim(p_address) = '' then
    raise exception 'Pharmacy address is required';
  end if;

  insert into public.organizations (name, phone, address)
  values (btrim(p_name), p_phone, btrim(p_address))
  returning id into v_organization_id;

  insert into public.branches (organization_id, name, address, phone, is_default)
  values (
    v_organization_id,
    coalesce(nullif(btrim(p_branch_name), ''), btrim(p_name)),
    p_branch_address,
    p_phone,
    true
  );

  insert into public.memberships (organization_id, user_id, role, status)
  values (v_organization_id, v_user_id, 'owner', 'active');

  return v_organization_id;
end;
$$;

revoke all on function public.create_pharmacy(text, text, text, text, text) from public;
grant execute on function public.create_pharmacy(text, text, text, text, text) to authenticated;
