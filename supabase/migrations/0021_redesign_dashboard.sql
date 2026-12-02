-- ============================================================================
-- 0021_redesign_dashboard.sql — Dashboard data for the redesign (R1)
--
-- Three read-only RPCs the new dashboard needs. All three are
-- SECURITY DEFINER with the role gate inside (owner/manager only),
-- revoked from public and granted to authenticated, like the
-- Phase 6 report RPCs. They read only the caller's own organization.
--
-- Display rules worth knowing:
--   * Top selling is net of returns (sold minus returned), sale-date
--     basis, completed sales only — the same basis as the sales
--     reports, so the dashboard and the reports agree.
--   * Stock summary buckets are mutually exclusive, so the donut
--     always adds up to total_batches: expired first (any quantity),
--     then out of stock (qty 0), then low stock (1–10 units),
--     then in stock (more than 10). The 10-unit line is a display
--     rule for the dashboard only, not a reorder rule.
--   * Payment outstanding is the CURRENT amount owed on confirmed
--     purchases (all time, not just the range) — a due from last
--     month is still due today.
-- ============================================================================

create or replace function public.report_top_selling(
  p_organization_id uuid,
  p_branch_id uuid,
  p_from date,
  p_to date,
  p_limit integer default 5
)
returns table (
  medicine_id uuid,
  brand_name text,
  strength text,
  units_sold bigint,
  revenue numeric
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
    m.id,
    m.brand_name,
    m.strength,
    coalesce(sum(si.quantity - si.quantity_returned), 0)::bigint,
    coalesce(sum((si.quantity - si.quantity_returned)::numeric * si.unit_price), 0)
  from public.sale_items si
  join public.sales s on s.id = si.sale_id
  join public.medicines m on m.id = si.medicine_id
  where s.organization_id = p_organization_id
    and s.status = 'completed'
    and (p_branch_id is null or s.branch_id = p_branch_id)
    and (s.created_at at time zone 'Asia/Dhaka')::date between p_from and p_to
  group by m.id, m.brand_name, m.strength
  having coalesce(sum(si.quantity - si.quantity_returned), 0) > 0
  order by 5 desc, 4 desc
  limit greatest(p_limit, 1);
end;
$$;

revoke all on function public.report_top_selling(uuid, uuid, date, date, integer) from public;
grant execute on function public.report_top_selling(uuid, uuid, date, date, integer) to authenticated;

create or replace function public.report_stock_summary(
  p_organization_id uuid,
  p_branch_id uuid
)
returns table (
  total_batches bigint,
  total_units bigint,
  in_stock bigint,
  low_stock bigint,
  out_of_stock bigint,
  expired bigint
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
    count(*)::bigint,
    coalesce(sum(b.quantity_on_hand), 0)::bigint,
    count(*) filter (where b.expiry_date >= current_date and b.quantity_on_hand > 10)::bigint,
    count(*) filter (where b.expiry_date >= current_date and b.quantity_on_hand between 1 and 10)::bigint,
    count(*) filter (where b.expiry_date >= current_date and b.quantity_on_hand = 0)::bigint,
    count(*) filter (where b.expiry_date < current_date)::bigint
  from public.inventory_batches b
  where b.organization_id = p_organization_id
    and (p_branch_id is null or b.branch_id = p_branch_id);
end;
$$;

revoke all on function public.report_stock_summary(uuid, uuid) from public;
grant execute on function public.report_stock_summary(uuid, uuid) to authenticated;

create or replace function public.report_payment_summary(
  p_organization_id uuid,
  p_branch_id uuid,
  p_from date,
  p_to date
)
returns table (
  received numeric,
  paid_out numeric,
  outstanding numeric
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_role text := public.organization_role(p_organization_id);
  v_received numeric;
  v_paid numeric;
  v_outstanding numeric;
begin
  if v_role is null or v_role not in ('owner', 'manager') then
    raise exception 'forbidden: owner or manager only' using errcode = '42501';
  end if;
  select coalesce(sum(amount) filter (where direction = 'in'), 0),
         coalesce(sum(amount) filter (where direction = 'out'), 0)
    into v_received, v_paid
  from public.payments
  where organization_id = p_organization_id
    and (p_branch_id is null or branch_id = p_branch_id)
    and (created_at at time zone 'Asia/Dhaka')::date between p_from and p_to;
  select coalesce(sum(p.total - coalesce(pr.refund_total, 0) - p.paid_amount), 0)
    into v_outstanding
  from public.purchases p
  left join (
    select purchase_id, sum(refund_amount) as refund_total
    from public.purchase_returns
    group by purchase_id
  ) pr on pr.purchase_id = p.id
  where p.organization_id = p_organization_id
    and p.status = 'confirmed'
    and (p_branch_id is null or p.branch_id = p_branch_id);
  return query select v_received, v_paid, v_outstanding;
end;
$$;

revoke all on function public.report_payment_summary(uuid, uuid, date, date) from public;
grant execute on function public.report_payment_summary(uuid, uuid, date, date) to authenticated;
