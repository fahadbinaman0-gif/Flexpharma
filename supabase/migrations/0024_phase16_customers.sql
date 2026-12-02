-- ---------------------------------------------------------------------------
-- pharmacyos bd — migration 0024: customers (phase 16, part 1)
-- ---------------------------------------------------------------------------
-- Tables:
--   * customers — the pharmacy's own customers (name, phone, address,
--     notes). A customer is deactivated, never deleted.
--   * sales.customer_id — which customer a sale belongs to. Nullable:
--     walk-in sales stay anonymous. ON DELETE SET NULL so removing a
--     customer row never deletes a financial record.
--
-- What is deliberately NOT here yet: the credit (baki) wiring. The
-- owner decides whether POS may sell on partial payment and track a
-- customer due; the due RPCs (record_due_payment, customer_balances)
-- and the create_sale change land in a follow-up migration once he
-- answers. This part — the registry + the sale link — is the same in
-- both designs.
--
-- No interest, no late fees, nothing of the sort anywhere here.
-- ---------------------------------------------------------------------------

create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  name text not null,
  phone text,
  address text,
  notes text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_customers_organization_id
  on public.customers (organization_id);
create index if not exists idx_customers_name
  on public.customers (organization_id, name);

alter table public.sales
  add column if not exists customer_id uuid
    references public.customers (id) on delete set null;
create index if not exists idx_sales_customer_id
  on public.sales (customer_id);

-- ---------------------------------------------------------------------------
-- updated_at trigger
-- ---------------------------------------------------------------------------
drop trigger if exists trg_customers_updated_at on public.customers;
create trigger trg_customers_updated_at
  before update on public.customers
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Row Level Security: customers are readable by active members;
-- writable by Owner / Manager. No delete policy: a customer is
-- deactivated (is_active), never deleted.
-- ---------------------------------------------------------------------------
alter table public.customers enable row level security;

drop policy if exists "customers_select_members" on public.customers;
create policy "customers_select_members" on public.customers
  for select to authenticated
  using (public.is_organization_member(organization_id));
drop policy if exists "customers_insert_owner_manager" on public.customers;
create policy "customers_insert_owner_manager" on public.customers
  for insert to authenticated
  with check (public.organization_role(organization_id) in ('owner', 'manager'));
drop policy if exists "customers_update_owner_manager" on public.customers;
create policy "customers_update_owner_manager" on public.customers
  for update to authenticated
  using (public.organization_role(organization_id) in ('owner', 'manager'))
  with check (public.organization_role(organization_id) in ('owner', 'manager'));
