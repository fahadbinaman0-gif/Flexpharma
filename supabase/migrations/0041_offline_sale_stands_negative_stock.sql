-- ---------------------------------------------------------------------------
-- 0041 — Offline sales stand when stock runs out ("sale stands")
-- ---------------------------------------------------------------------------
-- Decided rule (2026-12-06, Phases 2–3): an offline sale already
-- happened at the counter — if another sale took the last units
-- meanwhile, the sync must NOT fail the sale. The sale stands, the
-- shortfall goes negative on the earliest unexpired batch, and the
-- owner resolves it by adding stock. The batch shows its negative
-- number in Inventory and counts as out of stock there.
--
-- Two guards blocked this (both from migration 0005):
--   1. inventory_batches.quantity_on_hand has a CHECK >= 0.
--   2. apply_stock_movement() raises 'stock cannot go below zero'.
-- Both are relaxed ONLY for movements explicitly flagged
-- allow_negative. Every other movement is still refused below
-- zero, and the counter (online) sale still refuses a short sale
-- outright — the flag is set only by the offline sync path.
-- ---------------------------------------------------------------------------

-- 1. The flag on the ledger. Default false: existing inserts and
--    every other writer are unaffected.
alter table public.stock_movements
  add column if not exists allow_negative boolean not null default false;

-- 2. Drop the >= 0 CHECK on the batch quantity (name looked up by
--    definition, so a re-run or a renamed constraint still works).
--    The trigger below stays the guard for unflagged movements.
do $$
declare
  r record;
begin
  for r in
    select conname
    from pg_constraint
    where conrelid = 'public.inventory_batches'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) like '%quantity_on_hand >= 0%'
  loop
    execute 'alter table public.inventory_batches drop constraint '
      || quote_ident(r.conname);
  end loop;
end $$;

-- 3. The trigger: a flagged movement may drive the batch negative;
--    anything else is still refused below zero.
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
  if v_new_qty < 0 and not coalesce(new.allow_negative, false) then
    raise exception 'stock cannot go below zero';
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC: create_sale — now with p_allow_negative (11th arg). The old
-- 10-arg version is dropped first because its signature changes
-- (42P13). Everything else is the 0025 version, unchanged.
-- ---------------------------------------------------------------------------
drop function if exists public.create_sale(uuid, uuid, jsonb, numeric, text, numeric, text, text, uuid, uuid);

create or replace function public.create_sale(
  p_organization_id uuid,
  p_branch_id uuid,
  p_items jsonb,
  p_discount numeric default 0,
  p_payment_method text default 'cash',
  p_paid_amount numeric default null,
  p_customer_name text default null,
  p_customer_phone text default null,
  p_idempotency_key uuid default null,
  p_customer_id uuid default null,
  p_allow_negative boolean default false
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
  v_discount numeric := coalesce(p_discount, 0);
  v_subtotal numeric := 0;
  v_total numeric;
  v_paid numeric;
  v_sale_id uuid;
  v_invoice_no text;
  v_item jsonb;
  v_medicine_id uuid;
  v_qty integer;
  v_remaining integer;
  v_take integer;
  v_med public.medicines%rowtype;
  v_batch record;
  v_shortfall record;
  v_customer public.customers%rowtype;
  -- One allocation per batch actually used (a cart line may split).
  v_alloc_batch_ids uuid[] := '{}';
  v_alloc_batch_nos text[] := '{}';
  v_alloc_medicine_ids uuid[] := '{}';
  v_alloc_qtys integer[] := '{}';
  v_alloc_prices numeric[] := '{}';
  v_alloc_negative boolean[] := '{}';
  i integer;
begin
  if v_user_id is null then
    raise exception 'Not authenticated';
  end if;
  v_role := public.organization_role(p_organization_id);
  if v_role is null or v_role not in ('owner', 'manager', 'staff') then
    raise exception 'Only pharmacy members can sell';
  end if;
  if p_payment_method not in ('cash', 'bkash', 'nagad', 'card', 'other') then
    raise exception 'Invalid payment method';
  end if;
  if v_discount < 0 then
    raise exception 'Discount cannot be negative';
  end if;
  if p_items is null or jsonb_array_length(p_items) = 0 then
    raise exception 'Add at least one item';
  end if;
  if not exists (
    select 1 from public.branches b
    where b.id = p_branch_id and b.organization_id = p_organization_id
  ) then
    raise exception 'Branch not found in your pharmacy';
  end if;

  -- A picked customer must belong to this pharmacy and be active.
  -- The name/phone on the sale come from the customer row, so the
  -- invoice always shows the registered customer.
  if p_customer_id is not null then
    select * into v_customer from public.customers c
    where c.id = p_customer_id
      and c.organization_id = p_organization_id
      and c.is_active;
    if not found then
      raise exception 'Customer not found in your pharmacy';
    end if;
    p_customer_name := v_customer.name;
    p_customer_phone := v_customer.phone;
  end if;

  -- Idempotency: a retry with the same key returns the original sale.
  select id into v_existing_id from public.sales
  where idempotency_key = v_key;
  if found then
    return v_existing_id;
  end if;

  -- Validate every item and FEFO-allocate it across unexpired batches.
  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_medicine_id := (v_item ->> 'medicine_id')::uuid;
    v_qty := (v_item ->> 'quantity')::integer;
    if v_qty is null or v_qty <= 0 then
      raise exception 'Quantity must be more than zero';
    end if;
    select * into v_med from public.medicines m
    where m.id = v_medicine_id
      and m.organization_id = p_organization_id
      and m.is_active;
    if not found then
      raise exception 'Medicine not found in your pharmacy';
    end if;

    v_remaining := v_qty;
    for v_batch in
      select b.id, b.batch_no, b.selling_price, b.quantity_on_hand
      from public.inventory_batches b
      where b.organization_id = p_organization_id
        and b.branch_id = p_branch_id
        and b.medicine_id = v_medicine_id
        and b.quantity_on_hand > 0
        and b.expiry_date >= current_date
      order by b.expiry_date asc, b.created_at asc
      for update
    loop
      exit when v_remaining <= 0;
      v_take := least(v_batch.quantity_on_hand, v_remaining);
      v_alloc_batch_ids := array_append(v_alloc_batch_ids, v_batch.id);
      v_alloc_batch_nos := array_append(v_alloc_batch_nos, v_batch.batch_no);
      v_alloc_medicine_ids := array_append(v_alloc_medicine_ids, v_medicine_id);
      v_alloc_qtys := array_append(v_alloc_qtys, v_take);
      v_alloc_prices := array_append(v_alloc_prices, v_batch.selling_price);
      v_alloc_negative := array_append(v_alloc_negative, false);
      v_subtotal := v_subtotal + (v_take * v_batch.selling_price);
      v_remaining := v_remaining - v_take;
    end loop;
    if v_remaining > 0 then
      if not coalesce(p_allow_negative, false) then
        raise exception 'Not enough stock for %', v_med.brand_name;
      end if;
      -- The sale already happened offline: it stands, and the
      -- shortfall goes negative on the earliest unexpired batch
      -- for the owner to resolve by adding stock. Expired
      -- batches never absorb a sale — if every batch is expired
      -- (or there is none) the sale is still refused.
      select b.id, b.batch_no, b.selling_price into v_shortfall
      from public.inventory_batches b
      where b.organization_id = p_organization_id
        and b.branch_id = p_branch_id
        and b.medicine_id = v_medicine_id
        and b.expiry_date >= current_date
      order by b.expiry_date asc, b.created_at asc
      limit 1
      for update;
      if not found then
        raise exception 'Not enough stock for %', v_med.brand_name;
      end if;
      v_alloc_batch_ids := array_append(v_alloc_batch_ids, v_shortfall.id);
      v_alloc_batch_nos := array_append(v_alloc_batch_nos, v_shortfall.batch_no);
      v_alloc_medicine_ids := array_append(v_alloc_medicine_ids, v_medicine_id);
      v_alloc_qtys := array_append(v_alloc_qtys, v_remaining);
      v_alloc_prices := array_append(v_alloc_prices, v_shortfall.selling_price);
      v_alloc_negative := array_append(v_alloc_negative, true);
      v_subtotal := v_subtotal + (v_remaining * v_shortfall.selling_price);
      v_remaining := 0;
    end if;
  end loop;

  if v_discount > v_subtotal then
    raise exception 'Discount cannot be more than the sale total';
  end if;
  v_total := v_subtotal - v_discount;
  if v_total <= 0 then
    raise exception 'Sale total must be more than zero';
  end if;
  v_paid := coalesce(p_paid_amount, v_total);
  if v_paid < 0 then
    raise exception 'Payment cannot be negative';
  end if;
  if v_paid > v_total then
    raise exception 'Payment cannot be more than the sale total';
  end if;
  if v_paid < v_total and p_customer_id is null then
    raise exception 'Full payment is required unless a customer is set';
  end if;

  v_invoice_no := 'INV-' || to_char(current_date, 'YYYYMMDD')
    || '-' || lpad(nextval('public.sale_invoice_seq')::text, 5, '0');

  insert into public.sales (
    organization_id, branch_id, invoice_no, status,
    subtotal, discount, total, paid_amount, payment_method,
    customer_name, customer_phone, customer_id, sold_by, idempotency_key
  ) values (
    p_organization_id, p_branch_id, v_invoice_no, 'completed',
    v_subtotal, v_discount, v_total, v_paid, p_payment_method,
    nullif(btrim(coalesce(p_customer_name, '')), ''),
    nullif(btrim(coalesce(p_customer_phone, '')), ''),
    p_customer_id,
    v_user_id, v_key
  ) returning id into v_sale_id;

  for i in 1 .. array_length(v_alloc_batch_ids, 1)
  loop
    insert into public.sale_items (
      sale_id, medicine_id, batch_id, batch_no,
      quantity, unit_price, line_total
    ) values (
      v_sale_id, v_alloc_medicine_ids[i], v_alloc_batch_ids[i],
      v_alloc_batch_nos[i], v_alloc_qtys[i], v_alloc_prices[i],
      v_alloc_qtys[i] * v_alloc_prices[i]
    );
    insert into public.stock_movements (
      organization_id, branch_id, batch_id, medicine_id,
      type, qty_change, reference_type, reference_id, created_by,
      allow_negative
    ) values (
      p_organization_id, p_branch_id, v_alloc_batch_ids[i],
      v_alloc_medicine_ids[i], 'SALE', -v_alloc_qtys[i],
      'sale', v_sale_id, v_user_id, v_alloc_negative[i]
    );
  end loop;

  -- No payment row for a fully-unpaid (full baki) sale: payments
  -- require amount > 0, and a 0 row would be noise.
  if v_paid > 0 then
    insert into public.payments (
      organization_id, branch_id, type, reference_type, reference_id,
      direction, method, amount, created_by
    ) values (
      p_organization_id, p_branch_id, 'sale', 'sale', v_sale_id,
      'in', p_payment_method, v_paid, v_user_id
    );
  end if;

  return v_sale_id;
end;
$$;

revoke all on function public.create_sale(uuid, uuid, jsonb, numeric, text, numeric, text, text, uuid, uuid, boolean) from public;
grant execute on function public.create_sale(uuid, uuid, jsonb, numeric, text, numeric, text, text, uuid, uuid, boolean) to authenticated;
