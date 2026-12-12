-- ---------------------------------------------------------------------------
-- 0044 — Purchase invoice total check
-- ---------------------------------------------------------------------------
-- A purchase already carries the supplier's invoice NUMBER, but not the
-- total printed on that invoice — so nobody could answer "does what
-- we received match what the supplier charged?" The purchase form now
-- records the invoice total with the purchase, compares it against
-- the sum of the received lines, and warns when they differ by more
-- than ৳1.00. The warning never blocks saving: a discount, rounding
-- or transport charge can explain a real difference, and the owner
-- confirms it on the form instead.
--
-- No invoice-date column: the repo bans native date inputs in the
-- purchase form (the native picker garbles dates, verified live
-- 2026-12-03) and the approved month/year picker is expiry-specific
-- (future years only), so there is no honest way to enter a supplier
-- invoice date yet. The purchase's created_at already answers when
-- it was received.
--
--   * invoice_total is NULLABLE: purchases made before this change
--     have none, and the UI shows those as "not recorded" — no total
--     is ever invented for an old row. Leaving the total blank on a
--     new purchase is also allowed (an invoice with no total to
--     compare against).
--   * The CHECK keeps the total honest: a recorded total is >= 0.
--   * create_purchase_draft() gains one parameter, so the old
--     6-argument signature is dropped first (CREATE OR REPLACE
--     cannot change an argument list). The new parameter defaults
--     to null, so an older 6-argument call still resolves. The grant
--     is re-applied after the drop, exactly as migration 0043 did.
--   * The RPC stores the invoice total as given and never refuses
--     a mismatch — the check is a warning in the app, not a
--     database rule. The purchase `total` stays the sum of the
--     lines, computed here in NUMERIC as before.
-- ---------------------------------------------------------------------------

alter table public.purchases
  add column if not exists invoice_total numeric(12,2)
    check (invoice_total is null or invoice_total >= 0);

drop function if exists public.create_purchase_draft(uuid, uuid, uuid, text, jsonb, uuid);

create or replace function public.create_purchase_draft(
  p_organization_id uuid,
  p_branch_id uuid,
  p_supplier_id uuid,
  p_invoice_no text,
  p_items jsonb,
  p_idempotency_key uuid,
  p_invoice_total numeric default null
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
  if p_invoice_total is not null and p_invoice_total < 0 then
    raise exception 'Invoice total cannot be negative';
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
    status, subtotal, total, paid_amount, idempotency_key, created_by,
    invoice_total
  ) values (
    p_organization_id, p_branch_id, p_supplier_id, btrim(p_invoice_no),
    'draft', v_total, v_total, 0, p_idempotency_key, v_user_id,
    p_invoice_total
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

revoke all on function public.create_purchase_draft(uuid, uuid, uuid, text, jsonb, uuid, numeric) from public;
grant execute on function public.create_purchase_draft(uuid, uuid, uuid, text, jsonb, uuid, numeric) to authenticated;
