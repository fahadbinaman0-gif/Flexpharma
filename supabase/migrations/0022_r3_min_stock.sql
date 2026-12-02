-- ---------------------------------------------------------------------------
-- Migration 0022 — R3 (Inventory + Expiry redesign): min stock per
-- medicine, and the stock summary now uses it.
--
-- * medicines.min_stock — the level at or below which a batch counts as
--   low stock. Default 10, matching the old hard-coded 1–10 display
--   rule, so every existing medicine keeps the behaviour it had.
-- * report_stock_summary — rewritten so the low-stock bucket is
--   "unexpired, quantity 1..min_stock of its own medicine" instead of
--   the hard-coded 1..10. Return type is unchanged, so a plain
--   CREATE OR REPLACE is enough (no DROP needed — unlike 0020).
--   The dashboard donut and the inventory page share this one rule:
--   expired first (any quantity), then out of stock (0), then low
--   (<= min_stock), then in stock.
-- * No RLS change: min_stock is a column on the already-protected
--   medicines table.
-- ---------------------------------------------------------------------------

alter table public.medicines
  add column if not exists min_stock integer not null default 10
  check (min_stock >= 0);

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
    count(*) filter (where b.expiry_date >= current_date and b.quantity_on_hand > m.min_stock)::bigint,
    count(*) filter (where b.expiry_date >= current_date and b.quantity_on_hand between 1 and m.min_stock)::bigint,
    count(*) filter (where b.expiry_date >= current_date and b.quantity_on_hand = 0)::bigint,
    count(*) filter (where b.expiry_date < current_date)::bigint
  from public.inventory_batches b
  join public.medicines m on m.id = b.medicine_id
  where b.organization_id = p_organization_id
    and (p_branch_id is null or b.branch_id = p_branch_id);
end;
$$;

revoke all on function public.report_stock_summary(uuid, uuid) from public;
grant execute on function public.report_stock_summary(uuid, uuid) to authenticated;
