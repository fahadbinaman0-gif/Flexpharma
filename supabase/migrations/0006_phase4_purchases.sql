-- ---------------------------------------------------------------------------
-- pharmacyos bd — migration 0006: suppliers, purchases, purchase payments
-- (phase 4)
-- ---------------------------------------------------------------------------
-- SECURITY MODEL (Phase 0 §5):
--   * Every row carries organization_id; RLS on all four tables.
--   * Money is NUMERIC(12,2) and always calculated server-side (inside
--     the RPCs) — the browser never decides a total, a price or a due.
--   * A purchase updates inventory ONLY through stock_movements, and
--     only when it is confirmed. Draft purchases change no stock.
--   * Supplier outstanding is CALCULATED from purchases minus payments,
--     never typed in.
--   * Idempotency: every purchase has a UNIQUE idempotency_key, and
--     confirming an already-confirmed purchase is a no-op, so a
--     double-click or a retried request can never add stock twice.
--   * Purchase returns are a FUTURE phase: a confirmed purchase can
--     only be reversed as a whole, and only while no payment has been
--     recorded against it (payment refunds do not exist yet).
-- ---------------------------------------------------------------------------

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table if not exists public.suppliers (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  name text not null,
  phone text,
  contact_person text,
  address text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.purchases (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  branch_id uuid not null references public.branches (id) on delete cascade,
  supplier_id uuid not null references public.suppliers (id) on delete restrict,
  invoice_no text not null,
  status text not null default 'draft'
    check (status in ('draft', 'confirmed', 'reversed')),
  subtotal numeric(12,2) not null default 0 check (subtotal >= 0),
  total numeric(12,2) not null default 0 check (total >= 0),
  paid_amount numeric(12,2) not null default 0 check (paid_amount >= 0),
  idempotency_key uuid not null default gen_random_uuid(),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint purchases_unique_invoice
    unique (organization_id, supplier_id, invoice_no),
  constraint purchases_paid_not_over_total
    check (paid_amount <= total)
);

create table if not exists public.purchase_items (
  id uuid primary key default gen_random_uuid(),
  purchase_id uuid not null references public.purchases (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  branch_id uuid not null references public.branches (id) on delete cascade,
  medicine_id uuid not null references public.medicines (id) on delete restrict,
  batch_no text not null,
  expiry_date date not null,
  quantity integer not null check (quantity > 0),
  purchase_price numeric(12,2) not null check (purchase_price >= 0),
  selling_price numeric(12,2) not null check (selling_price >= 0),
  line_total numeric(12,2) not null check (line_total >= 0),
  created_at timestamptz not null default now()
);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  branch_id uuid not null references public.branches (id) on delete cascade,
  type text not null check (type in ('sale', 'purchase')),
  reference_type text not null,
  reference_id uuid not null,
  direction text not null check (direction in ('in', 'out')),
  method text not null check (method in ('cash', 'bkash', 'nagad', 'card', 'other')),
  amount numeric(12,2) not null check (amount > 0),
  note text,
  idempotency_key uuid not null default gen_random_uuid(),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint payments_unique_idempotency unique (idempotency_key)
);

-- ---------------------------------------------------------------------------
-- Indexes
-- ---------------------------------------------------------------------------
create index if not exists idx_suppliers_organization_id
  on public.suppliers (organization_id);
create index if not exists idx_purchases_organization_id
  on public.purchases (organization_id);
create index if not exists idx_purchases_supplier_id
  on public.purchases (supplier_id);
create index if not exists idx_purchases_idempotency_key
  on public.purchases (idempotency_key);
create index if not exists idx_purchase_items_purchase_id
  on public.purchase_items (purchase_id);
create index if not exists idx_payments_organization_id
  on public.payments (organization_id);
create index if not exists idx_payments_reference
  on public.payments (reference_type, reference_id);

-- ---------------------------------------------------------------------------
-- updated_at triggers
-- ---------------------------------------------------------------------------
drop trigger if exists trg_suppliers_updated_at on public.suppliers;
create trigger trg_suppliers_updated_at
  before update on public.suppliers
  for each row execute function public.set_updated_at();

drop trigger if exists trg_purchases_updated_at on public.purchases;
create trigger trg_purchases_updated_at
  before update on public.purchases
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.suppliers enable row level security;
alter table public.purchases enable row level security;
alter table public.purchase_items enable row level security;
alter table public.payments enable row level security;

-- suppliers: readable by active members; writable by Owner / Manager.
-- No delete policy: a supplier is deactivated (is_active), never deleted.
drop policy if exists "suppliers_select_members" on public.suppliers;
create policy "suppliers_select_members" on public.suppliers
  for select to authenticated
  using (public.is_organization_member(organization_id));
drop policy if exists "suppliers_insert_owner_manager" on public.suppliers;
create policy "suppliers_insert_owner_manager" on public.suppliers
  for insert to authenticated
  with check (public.organization_role(organization_id) in ('owner', 'manager'));
drop policy if exists "suppliers_update_owner_manager" on public.suppliers;
create policy "suppliers_update_owner_manager" on public.suppliers
  for update to authenticated
  using (public.organization_role(organization_id) in ('owner', 'manager'))
  with check (public.organization_role(organization_id) in ('owner', 'manager'));

-- purchases: readable by active members; writable by Owner / Manager.
-- No delete policy: a purchase is reversed, never deleted.
drop policy if exists "purchases_select_members" on public.purchases;
create policy "purchases_select_members" on public.purchases
  for select to authenticated
  using (public.is_organization_member(organization_id));
drop policy if exists "purchases_insert_owner_manager" on public.purchases;
create policy "purchases_insert_owner_manager" on public.purchases
  for insert to authenticated
  with check (public.organization_role(organization_id) in ('owner', 'manager'));
drop policy if exists "purchases_update_owner_manager" on public.purchases;
create policy "purchases_update_owner_manager" on public.purchases
  for update to authenticated
  using (public.organization_role(organization_id) in ('owner', 'manager'))
  with check (public.organization_role(organization_id) in ('owner', 'manager'));

-- purchase_items: readable by active members; writable by Owner /
-- Manager (through the create-purchase RPC; direct inserts are also
-- allowed by policy but the app never uses them).
drop policy if exists "purchase_items_select_members" on public.purchase_items;
create policy "purchase_items_select_members" on public.purchase_items
  for select to authenticated
  using (public.is_organization_member(organization_id));
drop policy if exists "purchase_items_insert_owner_manager" on public.purchase_items;
create policy "purchase_items_insert_owner_manager" on public.purchase_items
  for insert to authenticated
  with check (public.organization_role(organization_id) in ('owner', 'manager'));

-- payments: readable by active members; inserts by Owner / Manager.
-- No update/delete policies: payments are append-only like the ledger.
drop policy if exists "payments_select_members" on public.payments;
create policy "payments_select_members" on public.payments
  for select to authenticated
  using (public.is_organization_member(organization_id));
drop policy if exists "payments_insert_owner_manager" on public.payments;
create policy "payments_insert_owner_manager" on public.payments
  for insert to authenticated
  with check (public.organization_role(organization_id) in ('owner', 'manager'));

-- ---------------------------------------------------------------------------
-- RPC: create a DRAFT purchase with its items, in ONE transaction.
-- Totals are computed here in NUMERIC — never in the browser.
-- Idempotent on idempotency_key: a retried call returns the existing
-- purchase instead of creating a duplicate.
-- ---------------------------------------------------------------------------
create or replace function public.create_purchase_draft(
  p_organization_id uuid,
  p_branch_id uuid,
  p_supplier_id uuid,
  p_invoice_no text,
  p_items jsonb,
  p_idempotency_key uuid
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_role text;
  v_purchase_id uuid;
  v_total numeric(12,2) := 0;
  v_item jsonb;
  v_medicine_id uuid;
  v_batch_no text;
  v_expiry date;
  v_qty integer;
  v_purchase_price numeric;
  v_selling_price numeric;
  v_line numeric(12,2);
begin
  if v_user_id is null then
    raise exception 'Not authenticated';
  end if;
  v_role := public.organization_role(p_organization_id);
  if v_role is null or v_role not in ('owner', 'manager') then
    raise exception 'forbidden: owner or manager only' using errcode = '42501';
  end if;
  if p_invoice_no is null or btrim(p_invoice_no) = '' then
    raise exception 'Invoice number is required';
  end if;
  if p_items is null or jsonb_array_length(p_items) = 0 then
    raise exception 'Add at least one item';
  end if;
  if not exists (
    select 1 from public.suppliers s
    where s.id = p_supplier_id and s.organization_id = p_organization_id
  ) then
    raise exception 'Supplier not found in your pharmacy';
  end if;
  if not exists (
    select 1 from public.branches b
    where b.id = p_branch_id and b.organization_id = p_organization_id
  ) then
    raise exception 'Branch not found in your pharmacy';
  end if;

  -- A retried call with the same key returns the original purchase.
  select id into v_purchase_id from public.purchases
    where idempotency_key = p_idempotency_key;
  if found then
    return v_purchase_id;
  end if;

  -- Validate every item first, so a bad item can never leave a
  -- half-created purchase behind.
  for v_item in select * from jsonb_array_elements(p_items) loop
    v_medicine_id := (v_item ->> 'medicine_id')::uuid;
    v_batch_no := btrim(v_item ->> 'batch_no');
    v_expiry := (v_item ->> 'expiry_date')::date;
    v_qty := (v_item ->> 'quantity')::integer;
    v_purchase_price := (v_item ->> 'purchase_price')::numeric;
    v_selling_price := (v_item ->> 'selling_price')::numeric;
    if v_batch_no is null or v_batch_no = '' then
      raise exception 'Every item needs a batch number';
    end if;
    if v_expiry is null then
      raise exception 'Every item needs an expiry date';
    end if;
    if v_qty is null or v_qty <= 0 then
      raise exception 'Every item quantity must be more than zero';
    end if;
    if v_purchase_price is null or v_purchase_price < 0
      or v_selling_price is null or v_selling_price < 0 then
      raise exception 'Item prices cannot be negative';
    end if;
    if not exists (
      select 1 from public.medicines m
      where m.id = v_medicine_id and m.organization_id = p_organization_id
    ) then
      raise exception 'Medicine not found in your pharmacy';
    end if;
    v_total := v_total + (v_qty::numeric * v_purchase_price);
  end loop;

  insert into public.purchases (
    organization_id, branch_id, supplier_id, invoice_no,
    status, subtotal, total, paid_amount, idempotency_key, created_by
  ) values (
    p_organization_id, p_branch_id, p_supplier_id, btrim(p_invoice_no),
    'draft', v_total, v_total, 0, p_idempotency_key, v_user_id
  ) returning id into v_purchase_id;

  for v_item in select * from jsonb_array_elements(p_items) loop
    v_medicine_id := (v_item ->> 'medicine_id')::uuid;
    v_batch_no := btrim(v_item ->> 'batch_no');
    v_expiry := (v_item ->> 'expiry_date')::date;
    v_qty := (v_item ->> 'quantity')::integer;
    v_purchase_price := (v_item ->> 'purchase_price')::numeric;
    v_selling_price := (v_item ->> 'selling_price')::numeric;
    v_line := v_qty::numeric * v_purchase_price;
    insert into public.purchase_items (
      purchase_id, organization_id, branch_id, medicine_id,
      batch_no, expiry_date, quantity, purchase_price, selling_price, line_total
    ) values (
      v_purchase_id, p_organization_id, p_branch_id, v_medicine_id,
      v_batch_no, v_expiry, v_qty, v_purchase_price, v_selling_price, v_line
    );
  end loop;

  return v_purchase_id;
end;
$$;

revoke all on function public.create_purchase_draft(uuid, uuid, uuid, text, jsonb, uuid) from public;
grant execute on function public.create_purchase_draft(uuid, uuid, uuid, text, jsonb, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- RPC: confirm a draft purchase. Creates the batches and the PURCHASE
-- stock movements in ONE transaction, then marks the purchase
-- confirmed. A retried confirm on an already-confirmed purchase is a
-- no-op — stock can never be added twice.
-- ---------------------------------------------------------------------------
create or replace function public.confirm_purchase(p_purchase_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_purchase public.purchases%rowtype;
  v_role text;
  v_item public.purchase_items%rowtype;
  v_batch_id uuid;
begin
  if v_user_id is null then
    raise exception 'Not authenticated';
  end if;
  select * into v_purchase from public.purchases where id = p_purchase_id for update;
  if not found then
    raise exception 'Purchase not found';
  end if;
  if v_purchase.status = 'confirmed' then
    return v_purchase.id;
  end if;
  if v_purchase.status <> 'draft' then
    raise exception 'Only a draft purchase can be confirmed';
  end if;
  v_role := public.organization_role(v_purchase.organization_id);
  if v_role is null or v_role not in ('owner', 'manager') then
    raise exception 'forbidden: owner or manager only' using errcode = '42501';
  end if;

  for v_item in
    select * from public.purchase_items
    where purchase_id = p_purchase_id order by created_at asc
  loop
    insert into public.inventory_batches (
      organization_id, branch_id, medicine_id, batch_no,
      expiry_date, purchase_price, selling_price, quantity_on_hand
    ) values (
      v_item.organization_id, v_item.branch_id, v_item.medicine_id, v_item.batch_no,
      v_item.expiry_date, v_item.purchase_price, v_item.selling_price, 0
    )
    on conflict (organization_id, branch_id, medicine_id, batch_no)
    do update set
      expiry_date = excluded.expiry_date,
      purchase_price = excluded.purchase_price,
      selling_price = excluded.selling_price
    returning id into v_batch_id;

    insert into public.stock_movements (
      organization_id, branch_id, batch_id, medicine_id,
      type, qty_change, reference_type, reference_id, note, created_by
    ) values (
      v_item.organization_id, v_item.branch_id, v_batch_id, v_item.medicine_id,
      'PURCHASE', v_item.quantity, 'purchase', p_purchase_id,
      'Purchase ' || v_purchase.invoice_no, v_user_id
    );
  end loop;

  update public.purchases set status = 'confirmed' where id = p_purchase_id;
  return p_purchase_id;
end;
$$;

revoke all on function public.confirm_purchase(uuid) from public;
grant execute on function public.confirm_purchase(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- RPC: record a payment against a confirmed purchase. The payment row
-- and the paid_amount update happen together; overpayment is refused.
-- Idempotent on idempotency_key.
-- ---------------------------------------------------------------------------
create or replace function public.record_purchase_payment(
  p_purchase_id uuid,
  p_method text,
  p_amount numeric,
  p_note text default null,
  p_idempotency_key uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_purchase public.purchases%rowtype;
  v_role text;
  v_payment_id uuid;
  v_key uuid := coalesce(p_idempotency_key, gen_random_uuid());
begin
  if v_user_id is null then
    raise exception 'Not authenticated';
  end if;
  if p_method not in ('cash', 'bkash', 'nagad', 'card', 'other') then
    raise exception 'Invalid payment method';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'Payment amount must be more than zero';
  end if;

  select id into v_payment_id from public.payments
    where idempotency_key = v_key;
  if found then
    return v_payment_id;
  end if;

  select * into v_purchase from public.purchases where id = p_purchase_id for update;
  if not found then
    raise exception 'Purchase not found';
  end if;
  if v_purchase.status <> 'confirmed' then
    raise exception 'Payments can only be recorded for a confirmed purchase';
  end if;
  if v_purchase.paid_amount + p_amount > v_purchase.total then
    raise exception 'Payment is more than the amount due';
  end if;
  v_role := public.organization_role(v_purchase.organization_id);
  if v_role is null or v_role not in ('owner', 'manager') then
    raise exception 'forbidden: owner or manager only' using errcode = '42501';
  end if;

  insert into public.payments (
    organization_id, branch_id, type, reference_type, reference_id,
    direction, method, amount, note, idempotency_key, created_by
  ) values (
    v_purchase.organization_id, v_purchase.branch_id, 'purchase', 'purchase', p_purchase_id,
    'out', p_method, p_amount, nullif(btrim(coalesce(p_note, '')), ''), v_key, v_user_id
  ) returning id into v_payment_id;

  update public.purchases
    set paid_amount = paid_amount + p_amount
    where id = p_purchase_id;

  return v_payment_id;
end;
$$;

revoke all on function public.record_purchase_payment(uuid, text, numeric, text, uuid) from public;
grant execute on function public.record_purchase_payment(uuid, text, numeric, text, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- RPC: reverse a confirmed purchase as a whole (no partial returns in
-- Phase 4). Removes the stock the purchase added via PURCHASE_RETURN
-- movements and marks the purchase reversed. Refused when any payment
-- was recorded (payment refunds do not exist yet) or when the stock
-- has since been sold (the ledger refuses negative stock).
-- ---------------------------------------------------------------------------
create or replace function public.reverse_purchase(p_purchase_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_purchase public.purchases%rowtype;
  v_role text;
  v_item public.purchase_items%rowtype;
  v_batch_id uuid;
begin
  if v_user_id is null then
    raise exception 'Not authenticated';
  end if;
  select * into v_purchase from public.purchases where id = p_purchase_id for update;
  if not found then
    raise exception 'Purchase not found';
  end if;
  if v_purchase.status = 'reversed' then
    return v_purchase.id;
  end if;
  if v_purchase.status <> 'confirmed' then
    raise exception 'Only a confirmed purchase can be reversed';
  end if;
  if v_purchase.paid_amount > 0 then
    raise exception 'Cannot reverse a purchase with recorded payments';
  end if;
  v_role := public.organization_role(v_purchase.organization_id);
  if v_role is null or v_role not in ('owner', 'manager') then
    raise exception 'forbidden: owner or manager only' using errcode = '42501';
  end if;

  for v_item in
    select * from public.purchase_items
    where purchase_id = p_purchase_id order by created_at asc
  loop
    select id into v_batch_id from public.inventory_batches
    where organization_id = v_item.organization_id
      and branch_id = v_item.branch_id
      and medicine_id = v_item.medicine_id
      and batch_no = v_item.batch_no;
    if not found then
      raise exception 'Batch not found for purchase item';
    end if;
    insert into public.stock_movements (
      organization_id, branch_id, batch_id, medicine_id,
      type, qty_change, reference_type, reference_id, note, created_by
    ) values (
      v_item.organization_id, v_item.branch_id, v_batch_id, v_item.medicine_id,
      'PURCHASE_RETURN', -v_item.quantity, 'purchase', p_purchase_id,
      'Reversal of purchase ' || v_purchase.invoice_no, v_user_id
    );
  end loop;

  update public.purchases set status = 'reversed' where id = p_purchase_id;
  return p_purchase_id;
end;
$$;

revoke all on function public.reverse_purchase(uuid) from public;
grant execute on function public.reverse_purchase(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- RPC: outstanding balance per supplier — sum of (total - paid) over
-- confirmed purchases. Read-only; any active member may call it.
-- ---------------------------------------------------------------------------
create or replace function public.supplier_balances(p_organization_id uuid)
returns table (
  supplier_id uuid,
  outstanding numeric
)
language sql
stable
security definer
set search_path = public
as $$
  select s.id, coalesce(sum(p.total - p.paid_amount), 0)
  from public.suppliers s
  left join public.purchases p
    on p.supplier_id = s.id
    and p.status = 'confirmed'
  where s.organization_id = p_organization_id
    and public.is_organization_member(p_organization_id)
  group by s.id;
$$;

revoke all on function public.supplier_balances(uuid) from public;
grant execute on function public.supplier_balances(uuid) to authenticated;
