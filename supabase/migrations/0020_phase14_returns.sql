-- ============================================================================
-- 0020_phase14_returns.sql — Per-item sale returns + purchase returns
-- (Phase 14)
--
-- Before this phase, a sale or purchase could only be reversed as a
-- whole (reverse_sale / reverse_purchase). Now individual items can be
-- returned, in whole or in part:
--
--  * sale_returns + sale_return_items — a customer brings back some of
--    what they bought. The refund is the returned quantity times the
--    unit price they paid, refunded by the sale's own payment method,
--    recorded as a payments row (type 'sale', direction 'out', note
--    'Sale return') so the sale's Payments list shows it. Good-
--    condition items go back to the SAME batch through a SALE_RETURN
--    stock movement (sellable again); damaged items never re-enter
--    sellable stock — no movement is written for them, they are only
--    recorded as returned-damaged. When every item of a sale is fully
--    returned, the sale becomes 'returned', exactly as a whole
--    reversal does.
--  * purchase_returns + purchase_return_items — some of what was
--    bought goes back to the supplier. The stock leaves through a
--    PURCHASE_RETURN movement (never below zero — the ledger refuses
--    it, and the RPC checks first with a plain message). No payment
--    row is written: the return reduces what is owed, so the
--    supplier's outstanding falls by the refund amount. If the
--    purchase was already paid in full, the outstanding goes negative
--    — that means the supplier owes the pharmacy the money back.
--    When every item of a purchase is fully returned, it becomes
--    'reversed', exactly as a whole reversal does.
--
-- Rules enforced inside the RPCs (never in the browser):
--  * Only completed sales / confirmed purchases can be returned.
--  * A line can never be returned more than sold/bought minus what
--    was already returned (tracked on sale_items.quantity_returned /
--    purchase_items.quantity_returned).
--  * A purchase return can never take more than the batch still holds
--    (some of it may have been sold since).
--  * Whole-sale / whole-purchase reversal now refuses when ANY item
--    return already exists — reversing the full original quantities
--    would return stock twice. The plain message points at the
--    per-item return instead.
--  * Idempotency: a retried call with the same key returns the
--    original return instead of returning twice.
--
-- Reports (same migration, CREATE OR REPLACE with unchanged
-- signatures except the added `returns` column):
--  * report_sales_summary / report_sales_by_day / report_profit gain
--    a `returns` column: refunds for returns whose SALE falls in the
--    range (sale-date basis, so a sale's whole economics stay in its
--    own month). net_sales = total - returns; COGS subtracts the
--    purchase price of returned items. ALSO FIXED HERE: gross_sales
--    was sum(total) while net_sales subtracted the discount AGAIN
--    (total is already subtotal - discount, see create_sale), so any
--    discounted sale made the reports wrong. gross_sales is now
--    sum(subtotal) and net_sales is sum(total) - returns.
--  * report_purchases_summary / supplier_balances: totals and
--    outstanding are net of purchase returns (total - returned -
--    paid). record_purchase_payment's overpayment check uses the same
--    net total, so a payment after a return cannot overpay.
--
-- Money is NUMERIC(12,2) and always computed server-side. No
-- interest, no late fees, nothing of the sort anywhere here.
-- ============================================================================

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table if not exists public.sale_returns (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  branch_id uuid not null references public.branches (id) on delete cascade,
  sale_id uuid not null references public.sales (id) on delete cascade,
  condition text not null default 'good' check (condition in ('good', 'damaged')),
  refund_amount numeric(12,2) not null check (refund_amount >= 0),
  refund_method text not null
    check (refund_method in ('cash', 'bkash', 'nagad', 'card', 'other')),
  note text,
  idempotency_key uuid not null default gen_random_uuid(),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint sale_returns_unique_idempotency unique (idempotency_key)
);

create table if not exists public.sale_return_items (
  id uuid primary key default gen_random_uuid(),
  sale_return_id uuid not null references public.sale_returns (id) on delete cascade,
  sale_item_id uuid not null references public.sale_items (id) on delete restrict,
  medicine_id uuid not null references public.medicines (id) on delete restrict,
  batch_id uuid not null references public.inventory_batches (id) on delete restrict,
  quantity integer not null check (quantity > 0),
  unit_price numeric(12,2) not null check (unit_price >= 0),
  purchase_price numeric(12,2) not null check (purchase_price >= 0),
  line_total numeric(12,2) not null check (line_total >= 0),
  created_at timestamptz not null default now()
);

create table if not exists public.purchase_returns (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  branch_id uuid not null references public.branches (id) on delete cascade,
  purchase_id uuid not null references public.purchases (id) on delete cascade,
  refund_amount numeric(12,2) not null check (refund_amount >= 0),
  note text,
  idempotency_key uuid not null default gen_random_uuid(),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint purchase_returns_unique_idempotency unique (idempotency_key)
);

create table if not exists public.purchase_return_items (
  id uuid primary key default gen_random_uuid(),
  purchase_return_id uuid not null references public.purchase_returns (id) on delete cascade,
  purchase_item_id uuid not null references public.purchase_items (id) on delete restrict,
  medicine_id uuid not null references public.medicines (id) on delete restrict,
  batch_id uuid not null references public.inventory_batches (id) on delete restrict,
  batch_no text not null,
  quantity integer not null check (quantity > 0),
  purchase_price numeric(12,2) not null check (purchase_price >= 0),
  line_total numeric(12,2) not null check (line_total >= 0),
  created_at timestamptz not null default now()
);

-- Track how much of each line was already returned, so a line can
-- never be returned twice over. Checked against the sold/bought
-- quantity by the RPCs (and by this CHECK as a backstop).
alter table public.sale_items
  add column if not exists quantity_returned integer not null default 0
    check (quantity_returned >= 0);
alter table public.sale_items
  drop constraint if exists sale_items_returned_not_over_sold;
alter table public.sale_items
  add constraint sale_items_returned_not_over_sold
    check (quantity_returned <= quantity);

alter table public.purchase_items
  add column if not exists quantity_returned integer not null default 0
    check (quantity_returned >= 0);
alter table public.purchase_items
  drop constraint if exists purchase_items_returned_not_over_bought;
alter table public.purchase_items
  add constraint purchase_items_returned_not_over_bought
    check (quantity_returned <= quantity);

-- ---------------------------------------------------------------------------
-- Indexes
-- ---------------------------------------------------------------------------
create index if not exists idx_sale_returns_sale_id
  on public.sale_returns (sale_id);
create index if not exists idx_sale_return_items_return_id
  on public.sale_return_items (sale_return_id);
create index if not exists idx_purchase_returns_purchase_id
  on public.purchase_returns (purchase_id);
create index if not exists idx_purchase_return_items_return_id
  on public.purchase_return_items (purchase_return_id);

-- ---------------------------------------------------------------------------
-- Row Level Security: returns are read by members; all writes go
-- through the SECURITY DEFINER RPCs below, so there is no
-- insert/update/delete policy. A return is a financial record and is
-- never edited or deleted.
-- ---------------------------------------------------------------------------
alter table public.sale_returns enable row level security;
alter table public.sale_return_items enable row level security;
alter table public.purchase_returns enable row level security;
alter table public.purchase_return_items enable row level security;

drop policy if exists "sale_returns_select_members" on public.sale_returns;
create policy "sale_returns_select_members" on public.sale_returns
  for select using (public.is_organization_member(organization_id));

drop policy if exists "sale_return_items_select_members" on public.sale_return_items;
create policy "sale_return_items_select_members" on public.sale_return_items
  for select using (
    exists (
      select 1 from public.sale_returns r
      where r.id = sale_return_items.sale_return_id
        and public.is_organization_member(r.organization_id)
    )
  );

drop policy if exists "purchase_returns_select_members" on public.purchase_returns;
create policy "purchase_returns_select_members" on public.purchase_returns
  for select using (public.is_organization_member(organization_id));

drop policy if exists "purchase_return_items_select_members" on public.purchase_return_items;
create policy "purchase_return_items_select_members" on public.purchase_return_items
  for select using (
    exists (
      select 1 from public.purchase_returns r
      where r.id = purchase_return_items.purchase_return_id
        and public.is_organization_member(r.organization_id)
    )
  );

-- ---------------------------------------------------------------------------
-- RPC: return items of a completed sale (per-item, partial allowed)
-- ---------------------------------------------------------------------------
create or replace function public.create_sale_return(
  p_sale_id uuid,
  p_items jsonb,
  p_condition text default 'good',
  p_idempotency_key uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_role text;
  v_key uuid := coalesce(p_idempotency_key, gen_random_uuid());
  v_existing_id uuid;
  v_sale public.sales%rowtype;
  v_item jsonb;
  v_sale_item public.sale_items%rowtype;
  v_qty integer;
  v_refund numeric(12,2) := 0;
  v_return_id uuid;
  v_batch public.inventory_batches%rowtype;
  v_all_returned boolean;
begin
  if v_user_id is null then
    raise exception 'Not authenticated';
  end if;
  if p_condition not in ('good', 'damaged') then
    raise exception 'Return condition must be good or damaged';
  end if;
  if p_items is null or jsonb_array_length(p_items) = 0 then
    raise exception 'Choose at least one item to return';
  end if;

  -- Idempotency: a retry with the same key returns the original return.
  select id into v_existing_id from public.sale_returns
  where idempotency_key = v_key;
  if found then
    return v_existing_id;
  end if;

  select * into v_sale from public.sales where id = p_sale_id for update;
  if not found then
    raise exception 'Sale not found';
  end if;
  v_role := public.organization_role(v_sale.organization_id);
  if v_role is null or v_role not in ('owner', 'manager', 'staff') then
    raise exception 'Only pharmacy members can return a sale';
  end if;
  if v_sale.status <> 'completed' then
    raise exception 'Only a completed sale can be returned';
  end if;

  -- Validate every line first, so a bad line can never leave a
  -- half-created return behind.
  for v_item in select * from jsonb_array_elements(p_items) loop
    v_qty := (v_item ->> 'quantity')::integer;
    if v_qty is null or v_qty <= 0 then
      raise exception 'Return quantity must be more than zero';
    end if;
    select * into v_sale_item from public.sale_items
    where id = (v_item ->> 'sale_item_id')::uuid
      and sale_id = p_sale_id;
    if not found then
      raise exception 'Sale item not found in this sale';
    end if;
    if v_qty > v_sale_item.quantity - v_sale_item.quantity_returned then
      raise exception 'Cannot return more than was sold for this item';
    end if;
    v_refund := v_refund + (v_qty::numeric * v_sale_item.unit_price);
  end loop;
  if v_refund <= 0 then
    raise exception 'Refund amount must be more than zero';
  end if;

  insert into public.sale_returns (
    organization_id, branch_id, sale_id, condition,
    refund_amount, refund_method, idempotency_key, created_by
  ) values (
    v_sale.organization_id, v_sale.branch_id, p_sale_id, p_condition,
    v_refund, v_sale.payment_method, v_key, v_user_id
  ) returning id into v_return_id;

  for v_item in select * from jsonb_array_elements(p_items) loop
    v_qty := (v_item ->> 'quantity')::integer;
    select * into v_sale_item from public.sale_items
    where id = (v_item ->> 'sale_item_id')::uuid
      and sale_id = p_sale_id;
    select * into v_batch from public.inventory_batches
    where id = v_sale_item.batch_id;
    insert into public.sale_return_items (
      sale_return_id, sale_item_id, medicine_id, batch_id,
      quantity, unit_price, purchase_price, line_total
    ) values (
      v_return_id, v_sale_item.id, v_sale_item.medicine_id,
      v_sale_item.batch_id, v_qty, v_sale_item.unit_price,
      v_batch.purchase_price, v_qty::numeric * v_sale_item.unit_price
    );
    update public.sale_items
    set quantity_returned = quantity_returned + v_qty
    where id = v_sale_item.id;
    -- Good condition goes back to sellable stock of the same batch.
    -- Damaged never re-enters sellable stock: no movement is written.
    if p_condition = 'good' then
      insert into public.stock_movements (
        organization_id, branch_id, batch_id, medicine_id,
        type, qty_change, reference_type, reference_id, note, created_by
      ) values (
        v_sale.organization_id, v_sale.branch_id, v_sale_item.batch_id,
        v_sale_item.medicine_id, 'SALE_RETURN', v_qty,
        'sale', p_sale_id, 'Sale return', v_user_id
      );
    end if;
  end loop;

  insert into public.payments (
    organization_id, branch_id, type, reference_type, reference_id,
    direction, method, amount, note, created_by
  ) values (
    v_sale.organization_id, v_sale.branch_id, 'sale', 'sale', p_sale_id,
    'out', v_sale.payment_method, v_refund,
    'Sale return', v_user_id
  );

  -- Fully returned => the sale is 'returned', as a whole reversal does.
  select not exists (
    select 1 from public.sale_items
    where sale_id = p_sale_id and quantity_returned < quantity
  ) into v_all_returned;
  if v_all_returned then
    update public.sales set status = 'returned' where id = p_sale_id;
  end if;

  return v_return_id;
end;
$$;

revoke all on function public.create_sale_return(uuid, jsonb, text, uuid) from public;
grant execute on function public.create_sale_return(uuid, jsonb, text, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- RPC: return items of a confirmed purchase (per-item, partial allowed)
-- ---------------------------------------------------------------------------
create or replace function public.create_purchase_return(
  p_purchase_id uuid,
  p_items jsonb,
  p_idempotency_key uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_role text;
  v_key uuid := coalesce(p_idempotency_key, gen_random_uuid());
  v_existing_id uuid;
  v_purchase public.purchases%rowtype;
  v_item jsonb;
  v_purchase_item public.purchase_items%rowtype;
  v_qty integer;
  v_refund numeric(12,2) := 0;
  v_return_id uuid;
  v_batch public.inventory_batches%rowtype;
  v_all_returned boolean;
begin
  if v_user_id is null then
    raise exception 'Not authenticated';
  end if;
  if p_items is null or jsonb_array_length(p_items) = 0 then
    raise exception 'Choose at least one item to return';
  end if;

  -- Idempotency: a retry with the same key returns the original return.
  select id into v_existing_id from public.purchase_returns
  where idempotency_key = v_key;
  if found then
    return v_existing_id;
  end if;

  select * into v_purchase from public.purchases where id = p_purchase_id for update;
  if not found then
    raise exception 'Purchase not found';
  end if;
  v_role := public.organization_role(v_purchase.organization_id);
  if v_role is null or v_role not in ('owner', 'manager') then
    raise exception 'forbidden: owner or manager only' using errcode = '42501';
  end if;
  if v_purchase.status <> 'confirmed' then
    raise exception 'Only a confirmed purchase can be returned';
  end if;

  -- Validate every line first, so a bad line can never leave a
  -- half-created return behind.
  for v_item in select * from jsonb_array_elements(p_items) loop
    v_qty := (v_item ->> 'quantity')::integer;
    if v_qty is null or v_qty <= 0 then
      raise exception 'Return quantity must be more than zero';
    end if;
    select * into v_purchase_item from public.purchase_items
    where id = (v_item ->> 'purchase_item_id')::uuid
      and purchase_id = p_purchase_id;
    if not found then
      raise exception 'Purchase item not found in this purchase';
    end if;
    if v_qty > v_purchase_item.quantity - v_purchase_item.quantity_returned then
      raise exception 'Cannot return more than was bought for this item';
    end if;
    select * into v_batch from public.inventory_batches
    where organization_id = v_purchase_item.organization_id
      and branch_id = v_purchase_item.branch_id
      and medicine_id = v_purchase_item.medicine_id
      and batch_no = v_purchase_item.batch_no;
    if not found then
      raise exception 'Batch not found for purchase item';
    end if;
    if v_qty > v_batch.quantity_on_hand then
      raise exception 'Not enough stock left in this batch to return — some of it was already sold';
    end if;
    v_refund := v_refund + (v_qty::numeric * v_purchase_item.purchase_price);
  end loop;
  if v_refund <= 0 then
    raise exception 'Refund amount must be more than zero';
  end if;

  insert into public.purchase_returns (
    organization_id, branch_id, purchase_id,
    refund_amount, idempotency_key, created_by
  ) values (
    v_purchase.organization_id, v_purchase.branch_id, p_purchase_id,
    v_refund, v_key, v_user_id
  ) returning id into v_return_id;

  for v_item in select * from jsonb_array_elements(p_items) loop
    v_qty := (v_item ->> 'quantity')::integer;
    select * into v_purchase_item from public.purchase_items
    where id = (v_item ->> 'purchase_item_id')::uuid
      and purchase_id = p_purchase_id;
    select * into v_batch from public.inventory_batches
    where organization_id = v_purchase_item.organization_id
      and branch_id = v_purchase_item.branch_id
      and medicine_id = v_purchase_item.medicine_id
      and batch_no = v_purchase_item.batch_no;
    insert into public.purchase_return_items (
      purchase_return_id, purchase_item_id, medicine_id, batch_id,
      batch_no, quantity, purchase_price, line_total
    ) values (
      v_return_id, v_purchase_item.id, v_purchase_item.medicine_id,
      v_batch.id, v_purchase_item.batch_no, v_qty,
      v_purchase_item.purchase_price,
      v_qty::numeric * v_purchase_item.purchase_price
    );
    update public.purchase_items
    set quantity_returned = quantity_returned + v_qty
    where id = v_purchase_item.id;
    insert into public.stock_movements (
      organization_id, branch_id, batch_id, medicine_id,
      type, qty_change, reference_type, reference_id, note, created_by
    ) values (
      v_purchase.organization_id, v_purchase.branch_id, v_batch.id,
      v_purchase_item.medicine_id, 'PURCHASE_RETURN', -v_qty,
      'purchase', p_purchase_id, 'Purchase return', v_user_id
    );
  end loop;

  -- Fully returned => the purchase is 'reversed', as a whole
  -- reversal does.
  select not exists (
    select 1 from public.purchase_items
    where purchase_id = p_purchase_id and quantity_returned < quantity
  ) into v_all_returned;
  if v_all_returned then
    update public.purchases set status = 'reversed' where id = p_purchase_id;
  end if;

  return v_return_id;
end;
$$;

revoke all on function public.create_purchase_return(uuid, jsonb, uuid) from public;
grant execute on function public.create_purchase_return(uuid, jsonb, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Whole reversal now refuses when ANY item return already exists.
-- Reversing the full original quantities would return stock twice.
-- (Signatures unchanged; the bodies below are the 0009 / 0006
-- versions plus this one guard each.)
-- ---------------------------------------------------------------------------
create or replace function public.reverse_sale(p_sale_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_role text;
  v_sale public.sales%rowtype;
  v_item public.sale_items%rowtype;
begin
  if v_user_id is null then
    raise exception 'Not authenticated';
  end if;

  select * into v_sale from public.sales where id = p_sale_id for update;
  if not found then
    raise exception 'Sale not found';
  end if;
  v_role := public.organization_role(v_sale.organization_id);
  if v_role is null or v_role not in ('owner', 'manager', 'staff') then
    raise exception 'Only pharmacy members can reverse a sale';
  end if;
  if v_sale.status <> 'completed' then
    raise exception 'Only a completed sale can be reversed';
  end if;
  if exists (
    select 1 from public.sale_returns where sale_id = p_sale_id
  ) then
    raise exception 'This sale already has returned items. Return the remaining items from the sale page instead.';
  end if;

  for v_item in
    select * from public.sale_items where sale_id = p_sale_id
  loop
    insert into public.stock_movements (
      organization_id, branch_id, batch_id, medicine_id,
      type, qty_change, reference_type, reference_id, created_by
    ) values (
      v_sale.organization_id, v_sale.branch_id, v_item.batch_id,
      v_item.medicine_id, 'SALE_RETURN', v_item.quantity,
      'sale', p_sale_id, v_user_id
    );
  end loop;

  insert into public.payments (
    organization_id, branch_id, type, reference_type, reference_id,
    direction, method, amount, note, created_by
  ) values (
    v_sale.organization_id, v_sale.branch_id, 'sale', 'sale', p_sale_id,
    'out', v_sale.payment_method, v_sale.paid_amount,
    'Sale reversal', v_user_id
  );

  update public.sales set status = 'returned' where id = p_sale_id;
  return p_sale_id;
end;
$$;

revoke all on function public.reverse_sale(uuid) from public;
grant execute on function public.reverse_sale(uuid) to authenticated;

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
  if exists (
    select 1 from public.purchase_returns where purchase_id = p_purchase_id
  ) then
    raise exception 'This purchase already has returned items. Return the remaining items from the purchase page instead.';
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
-- Report RPCs, rewritten for returns (signatures unchanged except the
-- added `returns` column on the sales reports).
-- PostgreSQL cannot CREATE OR REPLACE a function whose return type
-- changes (ERROR 42P13 — seen live when this migration first ran).
-- These three gain a `returns` column, so drop them first; the
-- rewritten versions are recreated right after, and no other object
-- depends on them at CREATE time (PL/pgSQL bodies are stored as
-- text, not validated or linked then).
-- ---------------------------------------------------------------------------
drop function if exists public.report_sales_summary(uuid, uuid, date, date);
drop function if exists public.report_sales_by_day(uuid, uuid, date, date);
drop function if exists public.report_profit(uuid, uuid, date, date);

create or replace function public.report_sales_summary(
  p_organization_id uuid,
  p_branch_id uuid,
  p_from date,
  p_to date
)
returns table (
  gross_sales numeric,
  discounts numeric,
  returns numeric,
  net_sales numeric,
  sale_count bigint,
  cogs numeric,
  gross_profit numeric
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_role text := public.organization_role(p_organization_id);
  v_cogs numeric;
  v_returned_cogs numeric;
  v_returns numeric;
begin
  if v_role is null or v_role not in ('owner', 'manager') then
    raise exception 'forbidden: owner or manager only' using errcode = '42501';
  end if;
  select coalesce(sum(si.quantity * b.purchase_price), 0) into v_cogs
  from public.sale_items si
  join public.sales s2 on s2.id = si.sale_id
  join public.inventory_batches b on b.id = si.batch_id
  where s2.organization_id = p_organization_id
    and s2.status = 'completed'
    and (p_branch_id is null or s2.branch_id = p_branch_id)
    and (s2.created_at at time zone 'Asia/Dhaka')::date between p_from and p_to;
  -- Cost of the items that were later returned (sale-date basis: the
  -- return belongs to its sale's month, like the refund below).
  -- Only sales still 'completed' count here: a fully returned sale
  -- is already excluded from gross below, so its refund and its
  -- returned cost must be excluded too, or net would go negative.
  select coalesce(sum(sri.quantity * sri.purchase_price), 0) into v_returned_cogs
  from public.sale_return_items sri
  join public.sale_returns sr on sr.id = sri.sale_return_id
  join public.sales s3 on s3.id = sr.sale_id
  where s3.organization_id = p_organization_id
    and s3.status = 'completed'
    and (p_branch_id is null or s3.branch_id = p_branch_id)
    and (s3.created_at at time zone 'Asia/Dhaka')::date between p_from and p_to;
  select coalesce(sum(sr.refund_amount), 0) into v_returns
  from public.sale_returns sr
  join public.sales s4 on s4.id = sr.sale_id
  where s4.organization_id = p_organization_id
    and s4.status = 'completed'
    and (p_branch_id is null or s4.branch_id = p_branch_id)
    and (s4.created_at at time zone 'Asia/Dhaka')::date between p_from and p_to;
  return query
  select
    coalesce(sum(s.subtotal), 0),
    coalesce(sum(s.discount), 0),
    v_returns,
    coalesce(sum(s.total), 0) - v_returns,
    count(*),
    v_cogs - v_returned_cogs,
    coalesce(sum(s.total), 0) - v_returns - (v_cogs - v_returned_cogs)
  from public.sales s
  where s.organization_id = p_organization_id
    and s.status = 'completed'
    and (p_branch_id is null or s.branch_id = p_branch_id)
    and (s.created_at at time zone 'Asia/Dhaka')::date between p_from and p_to;
end;
$$;

create or replace function public.report_sales_by_day(
  p_organization_id uuid,
  p_branch_id uuid,
  p_from date,
  p_to date
)
returns table (
  day date,
  gross_sales numeric,
  discounts numeric,
  returns numeric,
  net_sales numeric,
  sale_count bigint
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_role text := public.organization_role(p_organization_id);
begin
  if v_role is null or v_role not in ('owner', 'manager') then
    raise exception 'forbidden: owner or manager only' using errcode = '42501';
  end if;
  return query
  select
    (s.created_at at time zone 'Asia/Dhaka')::date,
    coalesce(sum(s.subtotal), 0),
    coalesce(sum(s.discount), 0),
    coalesce(sum(coalesce(sr.refund_total, 0)), 0),
    coalesce(sum(s.total), 0) - coalesce(sum(coalesce(sr.refund_total, 0)), 0),
    count(*)
  from public.sales s
  left join (
    select sale_id, sum(refund_amount) as refund_total
    from public.sale_returns
    group by sale_id
  ) sr on sr.sale_id = s.id
  where s.organization_id = p_organization_id
    and s.status = 'completed'
    and (p_branch_id is null or s.branch_id = p_branch_id)
    and (s.created_at at time zone 'Asia/Dhaka')::date between p_from and p_to
  group by 1
  order by 1;
end;
$$;

create or replace function public.report_profit(
  p_organization_id uuid,
  p_branch_id uuid,
  p_from date,
  p_to date
)
returns table (
  gross_sales numeric,
  discounts numeric,
  returns numeric,
  net_sales numeric,
  cogs numeric,
  gross_profit numeric,
  expenses numeric,
  net_profit numeric
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_role text := public.organization_role(p_organization_id);
  v_summary record;
  v_expenses numeric;
begin
  if v_role is null or v_role <> 'owner' then
    raise exception 'forbidden: owner only' using errcode = '42501';
  end if;
  select * into v_summary
  from public.report_sales_summary(p_organization_id, p_branch_id, p_from, p_to);
  select coalesce(sum(e.amount), 0) into v_expenses
  from public.expenses e
  where e.organization_id = p_organization_id
    and (p_branch_id is null or e.branch_id = p_branch_id)
    and e.expense_date between p_from and p_to;
  return query select
    v_summary.gross_sales,
    v_summary.discounts,
    v_summary.returns,
    v_summary.net_sales,
    v_summary.cogs,
    v_summary.gross_profit,
    v_expenses,
    v_summary.gross_profit - v_expenses;
end;
$$;

create or replace function public.report_purchases_summary(
  p_organization_id uuid,
  p_branch_id uuid,
  p_from date,
  p_to date
)
returns table (
  total numeric,
  paid numeric,
  outstanding numeric,
  purchase_count bigint
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_role text := public.organization_role(p_organization_id);
begin
  if v_role is null or v_role not in ('owner', 'manager') then
    raise exception 'forbidden: owner or manager only' using errcode = '42501';
  end if;
  return query
  select
    coalesce(sum(p.total - coalesce(pr.refund_total, 0)), 0),
    coalesce(sum(p.paid_amount), 0),
    coalesce(sum(p.total - coalesce(pr.refund_total, 0) - p.paid_amount), 0),
    count(*)
  from public.purchases p
  left join (
    select purchase_id, sum(refund_amount) as refund_total
    from public.purchase_returns
    group by purchase_id
  ) pr on pr.purchase_id = p.id
  where p.organization_id = p_organization_id
    and p.status = 'confirmed'
    and (p_branch_id is null or p.branch_id = p_branch_id)
    and p.created_at::date between p_from and p_to;
end;
$$;

-- ---------------------------------------------------------------------------
-- supplier_balances and record_purchase_payment, rewritten so the
-- amount still owed is net of purchase returns.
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
  select s.id,
    coalesce(sum(p.total - coalesce(pr.refund_total, 0) - p.paid_amount), 0)
  from public.suppliers s
  left join public.purchases p
    on p.supplier_id = s.id
    and p.status = 'confirmed'
  left join (
    select purchase_id, sum(refund_amount) as refund_total
    from public.purchase_returns
    group by purchase_id
  ) pr on pr.purchase_id = p.id
  where s.organization_id = p_organization_id
    and public.is_organization_member(p_organization_id)
  group by s.id;
$$;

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
  v_returned numeric;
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
  select coalesce(sum(refund_amount), 0) into v_returned
  from public.purchase_returns
  where purchase_id = p_purchase_id;
  if v_purchase.paid_amount + p_amount > v_purchase.total - v_returned then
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

-- ---------------------------------------------------------------------------
-- Grants for the new RPCs (the rewritten ones keep their earlier
-- grants: CREATE OR REPLACE preserves privileges).
-- ---------------------------------------------------------------------------
revoke all on function public.create_sale_return(uuid, jsonb, text, uuid) from public;
grant execute on function public.create_sale_return(uuid, jsonb, text, uuid) to authenticated;
revoke all on function public.create_purchase_return(uuid, jsonb, uuid) from public;
grant execute on function public.create_purchase_return(uuid, jsonb, uuid) to authenticated;
