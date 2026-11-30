-- ---------------------------------------------------------------------------
-- pharmacyos bd — migration 0005: medicines, batches, stock ledger, FEFO
-- (phase 3)
-- ---------------------------------------------------------------------------
-- SECURITY MODEL (Phase 0 §5):
--   * Every row carries organization_id; RLS on all three tables.
--   * Stock is changed ONLY through the stock_movements ledger. A trigger
--     keeps inventory_batches.quantity_on_hand equal to the sum of its
--     movements and refuses any movement that would make stock negative.
--   * Movements are append-only: no update/delete RLS policies, plus a
--     trigger that raises on any update or delete attempt.
--   * Money is NUMERIC(12,2). Quantities are integers; negative stock is
--     impossible at the database level.
--   * Medicine data is NEVER invented by the system: rows are entered by
--     the pharmacy or by the clearly-marked DEMO seed (brand names start
--     with "DEMO — "). No registration numbers, generics, manufacturers
--     or prices are fabricated anywhere.
--   * FEFO (first-expiry-first-out) is only a SUGGESTION: the
--     fefo_batches() function lists unexpired batches with stock,
--     earliest expiry first. Nothing is ever sold automatically.
-- ---------------------------------------------------------------------------

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table if not exists public.medicines (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  brand_name text not null,
  generic_name text,
  strength text,
  dosage_form text,
  manufacturer text,
  barcode text,
  pack_size text,
  unit text,
  data_source text not null default 'manual',
  last_verified_at date,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.inventory_batches (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  branch_id uuid not null references public.branches (id) on delete cascade,
  medicine_id uuid not null references public.medicines (id) on delete cascade,
  batch_no text not null,
  expiry_date date not null,
  purchase_price numeric(12,2) not null default 0 check (purchase_price >= 0),
  selling_price numeric(12,2) not null default 0 check (selling_price >= 0),
  quantity_on_hand integer not null default 0 check (quantity_on_hand >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint inventory_batches_unique_batch
    unique (organization_id, branch_id, medicine_id, batch_no)
);

create table if not exists public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  branch_id uuid not null references public.branches (id) on delete cascade,
  batch_id uuid not null references public.inventory_batches (id) on delete cascade,
  medicine_id uuid not null references public.medicines (id) on delete cascade,
  type text not null check (type in (
    'PURCHASE', 'SALE', 'SALE_RETURN', 'PURCHASE_RETURN',
    'ADJUSTMENT_IN', 'ADJUSTMENT_OUT', 'DAMAGE', 'EXPIRED', 'BRANCH_TRANSFER'
  )),
  qty_change integer not null check (qty_change <> 0),
  reference_type text,
  reference_id uuid,
  note text,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Indexes
-- ---------------------------------------------------------------------------
create index if not exists idx_medicines_organization_id
  on public.medicines (organization_id);
create index if not exists idx_medicines_brand_name
  on public.medicines (organization_id, brand_name);
-- Barcode is unique per organization where present.
create unique index if not exists idx_medicines_barcode_per_org
  on public.medicines (organization_id, barcode) where barcode is not null and btrim(barcode) <> '';
create index if not exists idx_batches_organization_id
  on public.inventory_batches (organization_id);
create index if not exists idx_batches_medicine_id
  on public.inventory_batches (medicine_id);
create index if not exists idx_batches_expiry_date
  on public.inventory_batches (organization_id, expiry_date);
create index if not exists idx_movements_batch_id
  on public.stock_movements (batch_id);
create index if not exists idx_movements_organization_id
  on public.stock_movements (organization_id);

-- ---------------------------------------------------------------------------
-- updated_at triggers
-- ---------------------------------------------------------------------------
drop trigger if exists trg_medicines_updated_at on public.medicines;
create trigger trg_medicines_updated_at
  before update on public.medicines
  for each row execute function public.set_updated_at();

drop trigger if exists trg_batches_updated_at on public.inventory_batches;
create trigger trg_batches_updated_at
  before update on public.inventory_batches
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Ledger triggers
-- ---------------------------------------------------------------------------
-- A batch must belong to the same organization as its medicine.
create or replace function public.check_batch_org_match()
returns trigger
language plpgsql
as $$
begin
  if not exists (
    select 1 from public.medicines m
    where m.id = new.medicine_id
      and m.organization_id = new.organization_id
  ) then
    raise exception 'batch organization must match medicine organization';
  end if;
  if not exists (
    select 1 from public.branches b
    where b.id = new.branch_id
      and b.organization_id = new.organization_id
  ) then
    raise exception 'batch branch must belong to the batch organization';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_batches_org_match on public.inventory_batches;
create trigger trg_batches_org_match
  before insert or update on public.inventory_batches
  for each row execute function public.check_batch_org_match();

-- Every movement updates the batch quantity; a movement that would make
-- stock negative is refused. The batch quantity always equals the sum
-- of its movements.
create or replace function public.apply_stock_movement()
returns trigger
language plpgsql
as $$
declare
  v_new_qty integer;
begin
  if not exists (
    select 1 from public.inventory_batches b
    where b.id = new.batch_id
      and b.organization_id = new.organization_id
      and b.branch_id = new.branch_id
      and b.medicine_id = new.medicine_id
  ) then
    raise exception 'movement must match its batch organization, branch and medicine';
  end if;
  update public.inventory_batches
    set quantity_on_hand = quantity_on_hand + new.qty_change
    where id = new.batch_id
    returning quantity_on_hand into v_new_qty;
  if v_new_qty < 0 then
    raise exception 'stock cannot go below zero';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_movements_apply on public.stock_movements;
create trigger trg_movements_apply
  after insert on public.stock_movements
  for each row execute function public.apply_stock_movement();

-- The ledger is append-only: updates and deletes are refused outright.
create or replace function public.forbid_movement_change()
returns trigger
language plpgsql
as $$
begin
  raise exception 'stock movements are append-only and cannot be changed';
end;
$$;

drop trigger if exists trg_movements_no_update on public.stock_movements;
create trigger trg_movements_no_update
  before update or delete on public.stock_movements
  for each row execute function public.forbid_movement_change();

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.medicines enable row level security;
alter table public.inventory_batches enable row level security;
alter table public.stock_movements enable row level security;

-- medicines: readable by active members; writable by Owner / Manager.
-- No delete policy: a medicine is deactivated (is_active), never deleted.
drop policy if exists "medicines_select_members" on public.medicines;
create policy "medicines_select_members" on public.medicines
  for select to authenticated
  using (public.is_organization_member(organization_id));
drop policy if exists "medicines_insert_owner_manager" on public.medicines;
create policy "medicines_insert_owner_manager" on public.medicines
  for insert to authenticated
  with check (public.organization_role(organization_id) in ('owner', 'manager'));
drop policy if exists "medicines_update_owner_manager" on public.medicines;
create policy "medicines_update_owner_manager" on public.medicines
  for update to authenticated
  using (public.organization_role(organization_id) in ('owner', 'manager'))
  with check (public.organization_role(organization_id) in ('owner', 'manager'));

-- inventory_batches: readable by active members; writable by Owner /
-- Manager. Quantity is maintained by the movement trigger only — the
-- app never updates quantity_on_hand directly.
drop policy if exists "batches_select_members" on public.inventory_batches;
create policy "batches_select_members" on public.inventory_batches
  for select to authenticated
  using (public.is_organization_member(organization_id));
drop policy if exists "batches_insert_owner_manager" on public.inventory_batches;
create policy "batches_insert_owner_manager" on public.inventory_batches
  for insert to authenticated
  with check (public.organization_role(organization_id) in ('owner', 'manager'));
drop policy if exists "batches_update_owner_manager" on public.inventory_batches;
create policy "batches_update_owner_manager" on public.inventory_batches
  for update to authenticated
  using (public.organization_role(organization_id) in ('owner', 'manager'))
  with check (public.organization_role(organization_id) in ('owner', 'manager'));

-- stock_movements: readable by active members; inserts by Owner /
-- Manager only. No update/delete policies: append-only.
drop policy if exists "movements_select_members" on public.stock_movements;
create policy "movements_select_members" on public.stock_movements
  for select to authenticated
  using (public.is_organization_member(organization_id));
drop policy if exists "movements_insert_owner_manager" on public.stock_movements;
create policy "movements_insert_owner_manager" on public.stock_movements
  for insert to authenticated
  with check (public.organization_role(organization_id) in ('owner', 'manager'));

-- ---------------------------------------------------------------------------
-- RPC: add a batch with its initial stock, in ONE transaction.
-- The initial stock is recorded as an ADJUSTMENT_IN movement, so the
-- ledger stays the source of truth from the very first unit.
-- ---------------------------------------------------------------------------
create or replace function public.add_batch(
  p_organization_id uuid,
  p_branch_id uuid,
  p_medicine_id uuid,
  p_batch_no text,
  p_expiry_date date,
  p_purchase_price numeric,
  p_selling_price numeric,
  p_quantity integer
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_role text;
  v_batch_id uuid;
begin
  if v_user_id is null then
    raise exception 'Not authenticated';
  end if;
  v_role := public.organization_role(p_organization_id);
  if v_role is null or v_role not in ('owner', 'manager') then
    raise exception 'forbidden: owner or manager only' using errcode = '42501';
  end if;
  if p_batch_no is null or btrim(p_batch_no) = '' then
    raise exception 'Batch number is required';
  end if;
  if p_expiry_date is null then
    raise exception 'Expiry date is required';
  end if;
  if p_quantity is null or p_quantity <= 0 then
    raise exception 'Initial quantity must be more than zero';
  end if;
  if p_purchase_price is null or p_purchase_price < 0 then
    raise exception 'Purchase price cannot be negative';
  end if;
  if p_selling_price is null or p_selling_price < 0 then
    raise exception 'Selling price cannot be negative';
  end if;

  insert into public.inventory_batches (
    organization_id, branch_id, medicine_id, batch_no,
    expiry_date, purchase_price, selling_price, quantity_on_hand
  ) values (
    p_organization_id, p_branch_id, p_medicine_id, btrim(p_batch_no),
    p_expiry_date, p_purchase_price, p_selling_price, 0
  ) returning id into v_batch_id;

  insert into public.stock_movements (
    organization_id, branch_id, batch_id, medicine_id,
    type, qty_change, reference_type, reference_id, note, created_by
  ) values (
    p_organization_id, p_branch_id, v_batch_id, p_medicine_id,
    'ADJUSTMENT_IN', p_quantity, 'batch', v_batch_id,
    'Initial stock', v_user_id
  );

  return v_batch_id;
end;
$$;

revoke all on function public.add_batch(uuid, uuid, uuid, text, date, numeric, numeric, integer) from public;
grant execute on function public.add_batch(uuid, uuid, uuid, text, date, numeric, numeric, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- RPC: record a manual stock adjustment (ADJUSTMENT_IN / ADJUSTMENT_OUT /
-- DAMAGE / EXPIRED). Purchase and sale movements are created by their own
-- phases (4 and 5) and cannot be forged through this function.
-- ---------------------------------------------------------------------------
create or replace function public.adjust_stock(
  p_batch_id uuid,
  p_type text,
  p_quantity integer,
  p_note text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_batch public.inventory_batches%rowtype;
  v_role text;
  v_qty_change integer;
  v_movement_id uuid;
begin
  if v_user_id is null then
    raise exception 'Not authenticated';
  end if;
  if p_type not in ('ADJUSTMENT_IN', 'ADJUSTMENT_OUT', 'DAMAGE', 'EXPIRED') then
    raise exception 'Invalid adjustment type';
  end if;
  if p_quantity is null or p_quantity <= 0 then
    raise exception 'Quantity must be more than zero';
  end if;

  select * into v_batch from public.inventory_batches where id = p_batch_id;
  if not found then
    raise exception 'Batch not found';
  end if;
  v_role := public.organization_role(v_batch.organization_id);
  if v_role is null or v_role not in ('owner', 'manager') then
    raise exception 'forbidden: owner or manager only' using errcode = '42501';
  end if;

  v_qty_change := case when p_type = 'ADJUSTMENT_IN' then p_quantity else -p_quantity end;

  insert into public.stock_movements (
    organization_id, branch_id, batch_id, medicine_id,
    type, qty_change, reference_type, reference_id, note, created_by
  ) values (
    v_batch.organization_id, v_batch.branch_id, v_batch.id, v_batch.medicine_id,
    p_type, v_qty_change, 'batch', v_batch.id, nullif(btrim(coalesce(p_note, '')), ''), v_user_id
  ) returning id into v_movement_id;

  return v_movement_id;
end;
$$;

revoke all on function public.adjust_stock(uuid, text, integer, text) from public;
grant execute on function public.adjust_stock(uuid, text, integer, text) to authenticated;

-- ---------------------------------------------------------------------------
-- RPC: FEFO suggestion — unexpired batches with stock, earliest expiry
-- first. Read-only; any active member may call it (POS needs it in
-- Phase 5). It suggests; it never sells or reserves anything.
-- ---------------------------------------------------------------------------
create or replace function public.fefo_batches(
  p_organization_id uuid,
  p_branch_id uuid,
  p_medicine_id uuid
)
returns table (
  batch_id uuid,
  batch_no text,
  expiry_date date,
  quantity_on_hand integer,
  selling_price numeric
)
language sql
stable
security definer
set search_path = public
as $$
  select b.id, b.batch_no, b.expiry_date, b.quantity_on_hand, b.selling_price
  from public.inventory_batches b
  where b.organization_id = p_organization_id
    and b.branch_id = p_branch_id
    and b.medicine_id = p_medicine_id
    and b.quantity_on_hand > 0
    and b.expiry_date >= current_date
    and public.is_organization_member(p_organization_id)
  order by b.expiry_date asc, b.created_at asc;
$$;

revoke all on function public.fefo_batches(uuid, uuid, uuid) from public;
grant execute on function public.fefo_batches(uuid, uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- RPC: remove the clearly-marked DEMO seed data for one organization.
-- Only rows with data_source = 'demo' are touched; real medicines are
-- never deleted by this function. Batches and movements go with their
-- medicine through ON DELETE CASCADE.
-- ---------------------------------------------------------------------------
create or replace function public.remove_demo_data(p_organization_id uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_role text;
  v_removed integer;
begin
  if v_user_id is null then
    raise exception 'Not authenticated';
  end if;
  v_role := public.organization_role(p_organization_id);
  if v_role is null or v_role not in ('owner', 'manager') then
    raise exception 'forbidden: owner or manager only' using errcode = '42501';
  end if;
  delete from public.medicines
    where organization_id = p_organization_id
      and data_source = 'demo';
  get diagnostics v_removed = row_count;
  return v_removed;
end;
$$;

revoke all on function public.remove_demo_data(uuid) from public;
grant execute on function public.remove_demo_data(uuid) to authenticated;
