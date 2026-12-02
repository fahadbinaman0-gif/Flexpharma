-- ---------------------------------------------------------------------------
-- pharmacyos bd — migration 0025: credit sales / customer dues (phase 16, part 2)
-- ---------------------------------------------------------------------------
-- The owner decided (2026-12-01): baki is allowed — a sale to a named
-- customer may take partial payment, and the unpaid part is the
-- customer's due, collected later.
--
--   * create_sale() is REPLACED (old 9-arg version dropped first —
--     CREATE OR REPLACE cannot change a signature): new parameter
--     p_customer_id. When a customer is set, the sale may take any
--     payment from 0 up to the total; the rest is due. Without a
--     customer, the old rule stands: full payment, walk-in only.
--     The customer name/phone are snapshotted from the customer row,
--     never from free text, when a customer is picked.
--   * sale_due(p_sale_id) — the one canonical due for a sale:
--         total - returned_value - net_received
--     returned_value = sum of sale_returns.refund_amount for the sale;
--     net_received = payments in minus payments out for the sale.
--     This stays right after item returns too: a return refund is
--     money out, and the returned goods' value is subtracted as well.
--   * record_due_payment() — collect part of a due: refuses a
--     returned sale, a sale with no customer, an amount of 0 or less,
--     and an amount above the due. Inserts a payments row
--     (type 'sale', direction 'in', note 'Due payment' unless a note
--     is given) and grows sales.paid_amount by the same amount, in
--     one transaction. Idempotent on p_idempotency_key.
--   * customer_balances(p_organization_id) — outstanding due per
--     customer over completed sales only, mirroring supplier_balances.
--
-- No interest, no late fees, nothing of the sort anywhere here.
-- A due is never auto-charged and never grows on its own.
-- ---------------------------------------------------------------------------

-- One canonical due for a sale. Read-only; any active member may
-- call it (the app shows dues on the sale and customer pages).
create or replace function public.sale_due(p_sale_id uuid)
returns numeric
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(s.total, 0)
    - coalesce((
        select sum(sr.refund_amount)
        from public.sale_returns sr
        where sr.sale_id = s.id
      ), 0)
    - coalesce((
        select sum(case when p.direction = 'in' then p.amount else -p.amount end)
        from public.payments p
        where p.reference_type = 'sale'
          and p.reference_id = s.id
      ), 0)
  from public.sales s
  where s.id = p_sale_id
    and public.is_organization_member(s.organization_id);
$$;

revoke all on function public.sale_due(uuid) from public;
grant execute on function public.sale_due(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- RPC: create a sale — now with an optional customer and partial
-- payment (baki). The old version is dropped first because its
-- signature changes (42P13).
-- ---------------------------------------------------------------------------
drop function if exists public.create_sale(uuid, uuid, jsonb, numeric, text, numeric, text, text, uuid);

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
  p_customer_id uuid default null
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
  v_customer public.customers%rowtype;
  -- One allocation per batch actually used (a cart line may split).
  v_alloc_batch_ids uuid[] := '{}';
  v_alloc_batch_nos text[] := '{}';
  v_alloc_medicine_ids uuid[] := '{}';
  v_alloc_qtys integer[] := '{}';
  v_alloc_prices numeric[] := '{}';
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
      v_subtotal := v_subtotal + (v_take * v_batch.selling_price);
      v_remaining := v_remaining - v_take;
    end loop;
    if v_remaining > 0 then
      raise exception 'Not enough stock for %', v_med.brand_name;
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
      type, qty_change, reference_type, reference_id, created_by
    ) values (
      p_organization_id, p_branch_id, v_alloc_batch_ids[i],
      v_alloc_medicine_ids[i], 'SALE', -v_alloc_qtys[i],
      'sale', v_sale_id, v_user_id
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

revoke all on function public.create_sale(uuid, uuid, jsonb, numeric, text, numeric, text, text, uuid, uuid) from public;
grant execute on function public.create_sale(uuid, uuid, jsonb, numeric, text, numeric, text, text, uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- RPC: record a due payment against a completed customer sale.
-- ---------------------------------------------------------------------------
create or replace function public.record_due_payment(
  p_sale_id uuid,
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
  v_role text;
  v_sale public.sales%rowtype;
  v_due numeric;
  v_key uuid := coalesce(p_idempotency_key, gen_random_uuid());
  v_existing_id uuid;
  v_payment_id uuid;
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
    raise exception 'Only pharmacy members can record a due payment';
  end if;
  if v_sale.status <> 'completed' then
    raise exception 'Only a completed sale can take a due payment';
  end if;
  if v_sale.customer_id is null then
    raise exception 'This sale has no customer, so it has no due';
  end if;
  if p_method not in ('cash', 'bkash', 'nagad', 'card', 'other') then
    raise exception 'Invalid payment method';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'Enter an amount more than zero';
  end if;

  -- Idempotency: a retry with the same key returns the original payment.
  select id into v_existing_id from public.payments
  where idempotency_key = v_key;
  if found then
    return v_existing_id;
  end if;

  v_due := public.sale_due(p_sale_id);
  if v_due is null or v_due <= 0 then
    raise exception 'This sale has no due left';
  end if;
  if p_amount > v_due then
    raise exception 'Payment is more than the due';
  end if;

  insert into public.payments (
    organization_id, branch_id, type, reference_type, reference_id,
    direction, method, amount, note, idempotency_key, created_by
  ) values (
    v_sale.organization_id, v_sale.branch_id, 'sale', 'sale', p_sale_id,
    'in', p_method, p_amount,
    nullif(btrim(coalesce(p_note, '')), ''),
    v_key, v_user_id
  ) returning id into v_payment_id;

  update public.sales
  set paid_amount = paid_amount + p_amount
  where id = p_sale_id;

  return v_payment_id;
end;
$$;

revoke all on function public.record_due_payment(uuid, text, numeric, text, uuid) from public;
grant execute on function public.record_due_payment(uuid, text, numeric, text, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- RPC: outstanding due per customer (completed sales only).
-- ---------------------------------------------------------------------------
create or replace function public.customer_balances(p_organization_id uuid)
returns table (
  customer_id uuid,
  outstanding numeric
)
language sql
stable
security definer
set search_path = public
as $$
  select c.id, coalesce(sum(public.sale_due(s.id)), 0)
  from public.customers c
  left join public.sales s
    on s.customer_id = c.id
    and s.status = 'completed'
  where c.organization_id = p_organization_id
    and public.is_organization_member(p_organization_id)
  group by c.id;
$$;

revoke all on function public.customer_balances(uuid) from public;
grant execute on function public.customer_balances(uuid) to authenticated;
