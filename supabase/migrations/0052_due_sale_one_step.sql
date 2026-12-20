-- ---------------------------------------------------------------------------
-- 0052 — Due sale to a new customer in one transaction (owner 2026-12-19)
-- ---------------------------------------------------------------------------
-- The counter due sale used to save the Credit customer in one
-- request, then ring the sale in a second — the customer waited
-- through two round trips. This RPC does both in ONE transaction:
-- reuse-or-create the customer by phone (same normalization as
-- sameBdPhone in src/lib/customers.ts), then create_sale() against
-- them. If the sale fails, the customer write rolls back with it;
-- a retry reuses the same customer by phone, never a duplicate.
-- The app falls back to the old two-step server path if this
-- function is missing, so code and migration can land in any order.
--
-- Role: owner/manager only — the same people the customers insert
-- RLS policy allows. The app additionally enforces the
-- customers.manage module switch before calling.
-- ---------------------------------------------------------------------------

create or replace function public.create_sale_with_due_customer(
  p_organization_id uuid,
  p_branch_id uuid,
  p_items jsonb,
  p_discount numeric default 0,
  p_payment_method text default 'cash',
  p_paid_amount numeric default null,
  p_idempotency_key uuid default null,
  p_allow_negative boolean default false,
  p_customer_name text default null,
  p_customer_phone text default null,
  p_customer_address text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_role text;
  v_digits text;
  v_phone_norm text;
  v_customer public.customers%rowtype;
  v_reused boolean := false;
  v_sale_id uuid;
begin
  if v_user_id is null then
    raise exception 'Not authenticated';
  end if;
  v_role := public.organization_role(p_organization_id);
  if v_role is null or v_role not in ('owner', 'manager') then
    raise exception 'You cannot add a new due customer';
  end if;
  if coalesce(btrim(p_customer_name), '') = ''
     or coalesce(btrim(p_customer_phone), '') = ''
     or coalesce(btrim(p_customer_address), '') = '' then
    raise exception 'Due sale needs the customer name, a valid phone and address.';
  end if;

  -- Normalize like sameBdPhone: 8801XXXXXXXXX / 01XXXXXXXXX /
  -- 1XXXXXXXXX all become 8801XXXXXXXXX.
  v_digits := regexp_replace(p_customer_phone, '\D', '', 'g');
  v_phone_norm := case
    when length(v_digits) = 13 and v_digits like '880%' then v_digits
    when length(v_digits) = 11 and v_digits like '01%'
      then '880' || substr(v_digits, 2)
    when length(v_digits) = 10 and v_digits like '1%'
      then '880' || v_digits
    else v_digits
  end;

  select c.* into v_customer
  from public.customers c
  where c.organization_id = p_organization_id
    and c.phone is not null
    and length(v_phone_norm) >= 10
    and (case
      when length(regexp_replace(c.phone, '\D', '', 'g')) = 13
           and regexp_replace(c.phone, '\D', '', 'g') like '880%'
        then regexp_replace(c.phone, '\D', '', 'g')
      when length(regexp_replace(c.phone, '\D', '', 'g')) = 11
           and regexp_replace(c.phone, '\D', '', 'g') like '01%'
        then '880' || substr(regexp_replace(c.phone, '\D', '', 'g'), 2)
      when length(regexp_replace(c.phone, '\D', '', 'g')) = 10
           and regexp_replace(c.phone, '\D', '', 'g') like '1%'
        then '880' || regexp_replace(c.phone, '\D', '', 'g')
      else regexp_replace(c.phone, '\D', '', 'g')
    end) = v_phone_norm
  order by c.created_at asc
  limit 1;

  if found then
    v_reused := true;
    update public.customers
    set address = btrim(p_customer_address),
        is_active = true,
        customer_type = 'credit'
    where id = v_customer.id
      and organization_id = p_organization_id
    returning * into v_customer;
  else
    insert into public.customers (
      organization_id, name, phone, address, notes, customer_type
    ) values (
      p_organization_id, btrim(p_customer_name), btrim(p_customer_phone),
      btrim(p_customer_address), null, 'credit'
    )
    returning * into v_customer;
  end if;

  v_sale_id := public.create_sale(
    p_organization_id,
    p_branch_id,
    p_items,
    p_discount,
    p_payment_method,
    p_paid_amount,
    v_customer.name,
    v_customer.phone,
    p_idempotency_key,
    v_customer.id,
    p_allow_negative
  );

  return jsonb_build_object(
    'sale_id', v_sale_id,
    'customer_id', v_customer.id,
    'customer_name', v_customer.name,
    'customer_phone', v_customer.phone,
    'reused', v_reused
  );
end;
$$;

revoke all on function public.create_sale_with_due_customer(uuid, uuid, jsonb, numeric, text, numeric, uuid, boolean, text, text, text) from public;
revoke all on function public.create_sale_with_due_customer(uuid, uuid, jsonb, numeric, text, numeric, uuid, boolean, text, text, text) from anon;
grant execute on function public.create_sale_with_due_customer(uuid, uuid, jsonb, numeric, text, numeric, uuid, boolean, text, text, text) to authenticated;
