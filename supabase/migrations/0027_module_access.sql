-- ---------------------------------------------------------------------------
-- pharmacyos bd — migration 0027: owner-controlled module access
-- ---------------------------------------------------------------------------
-- The Owner can turn whole modules on or off for the Manager and Staff
-- roles of their own pharmacy (e.g. Staff sees only POS, or a Manager
-- loses Reports). The Owner always has everything and is never
-- toggleable. A missing row means "use the built-in default"
-- (staff: POS only; manager: everything except the owner-only areas),
-- so pharmacies that never touch the control behave exactly as before.
-- ---------------------------------------------------------------------------

create table if not exists public.organization_module_access (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null
    references public.organizations (id) on delete cascade,
  role text not null check (role in ('manager', 'staff')),
  module text not null check (module in (
    'pos.sell',
    'medicines.manage',
    'inventory.manage',
    'purchases.manage',
    'suppliers.manage',
    'customers.manage',
    'expenses.manage',
    'reports.view'
  )),
  enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_module_access_org_role_module
    unique (organization_id, role, module)
);

create index if not exists idx_module_access_org_role
  on public.organization_module_access (organization_id, role);

drop trigger if exists trg_module_access_updated_at
  on public.organization_module_access;
create trigger trg_module_access_updated_at
  before update on public.organization_module_access
  for each row execute function public.set_updated_at();

alter table public.organization_module_access enable row level security;

-- Members may read their own pharmacy's access map (the sidebar needs
-- it to hide modules the owner switched off); only the Owner writes.
drop policy if exists "module_access_select_members"
  on public.organization_module_access;
create policy "module_access_select_members"
  on public.organization_module_access
  for select to authenticated
  using (public.is_organization_member(organization_id));

drop policy if exists "module_access_insert_owner"
  on public.organization_module_access;
create policy "module_access_insert_owner"
  on public.organization_module_access
  for insert to authenticated
  with check (public.organization_role(organization_id) = 'owner');

drop policy if exists "module_access_update_owner"
  on public.organization_module_access;
create policy "module_access_update_owner"
  on public.organization_module_access
  for update to authenticated
  using (public.organization_role(organization_id) = 'owner')
  with check (public.organization_role(organization_id) = 'owner');

-- No delete policy: rows are switched off, never deleted.
