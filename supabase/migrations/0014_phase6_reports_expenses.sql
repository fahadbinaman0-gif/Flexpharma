-- ---------------------------------------------------------------------------
-- pharmacyos bd — migration 0014: phase 6 (expiry, expenses, reports)
-- ---------------------------------------------------------------------------
-- Tables:
--   * expenses — one row per business expense. Append-only: no update
--     or delete policies (a wrong entry is corrected by a new entry,
--     never by rewriting history). Amounts are NUMERIC, never floats.
--
-- RPCs (all SECURITY DEFINER, PL/pgSQL, role-checked at the top):
--   * report_sales_summary / report_sales_by_day — completed sales
--     only (returned sales are excluded from gross and COGS).
--   * report_profit — gross sales, discounts, net sales, COGS (from
--     the batch purchase price of each sold item), gross profit,
--     expenses, net profit. Owner-only: profit is sensitive.
--   * report_purchases_summary — confirmed purchases only.
--   * report_expenses_summary / report_expenses_by_category.
--   * report_stock_value / report_low_stock — current stock valued at
--     purchase price (and selling price for reference).
--   * report_expiry — batches by bucket (expired / 30 / 60 / 90 days),
--     using the same day-counts as the expiryBucket() helper.
--
-- Money rule: revenue is never labelled profit — gross profit is net
-- sales minus COGS, and net profit is gross profit minus expenses.
-- No interest, no late fees, nothing of the sort anywhere here.
-- ---------------------------------------------------------------------------

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- Expenses
-- ---------------------------------------------------------------------------

create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  branch_id uuid not null references public.branches (id) on delete cascade,
  category text not null check (category in ('rent', 'utilities', 'salaries', 'transport', 'maintenance', 'marketing', 'other')),
  amount numeric(12,2) not null check (amount > 0),
  expense_date date not null default current_date,
  note text,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_expenses_org_date
  on public.expenses (organization_id, expense_date desc);
create index if not exists idx_expenses_org_branch_date
  on public.expenses (organization_id, branch_id, expense_date desc);

alter table public.expenses enable row level security;

drop policy if exists expenses_select_members on public.expenses;
create policy expenses_select_members on public.expenses
  for select using (public.is_organization_member(organization_id));

drop policy if exists expenses_insert_owner_manager on public.expenses;
create policy expenses_insert_owner_manager on public.expenses
  for insert with check (
    public.organization_role(organization_id) in ('owner', 'manager')
  );

-- No update / delete policies: expenses are append-only.

-- ---------------------------------------------------------------------------
-- Report RPCs. Every one checks the caller's role for the pharmacy
-- first (owner/manager for reports, owner-only for profit) and raises
-- 42501 otherwise — an authenticated user can never read another
-- pharmacy's numbers by passing its id.
-- ---------------------------------------------------------------------------

create or replace function public.report_sales_summary(
  p_organization_id uuid,
  p_branch_id uuid,
  p_from date,
  p_to date
)
returns table (
  gross_sales numeric,
  discounts numeric,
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
  return query
  select
    coalesce(sum(s.total), 0),
    coalesce(sum(s.discount), 0),
    coalesce(sum(s.total - s.discount), 0),
    count(*),
    v_cogs,
    coalesce(sum(s.total - s.discount), 0) - v_cogs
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
    coalesce(sum(s.total), 0),
    coalesce(sum(s.discount), 0),
    coalesce(sum(s.total - s.discount), 0),
    count(*)
  from public.sales s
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
    coalesce(sum(p.total), 0),
    coalesce(sum(p.paid_amount), 0),
    coalesce(sum(p.total - p.paid_amount), 0),
    count(*)
  from public.purchases p
  where p.organization_id = p_organization_id
    and p.status = 'confirmed'
    and (p_branch_id is null or p.branch_id = p_branch_id)
    and p.created_at::date between p_from and p_to;
end;
$$;

create or replace function public.report_expenses_summary(
  p_organization_id uuid,
  p_branch_id uuid,
  p_from date,
  p_to date
)
returns table (
  total numeric,
  expense_count bigint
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
  select coalesce(sum(e.amount), 0), count(*)
  from public.expenses e
  where e.organization_id = p_organization_id
    and (p_branch_id is null or e.branch_id = p_branch_id)
    and e.expense_date between p_from and p_to;
end;
$$;

create or replace function public.report_expenses_by_category(
  p_organization_id uuid,
  p_branch_id uuid,
  p_from date,
  p_to date
)
returns table (
  category text,
  total numeric,
  expense_count bigint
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
  select e.category, coalesce(sum(e.amount), 0), count(*)
  from public.expenses e
  where e.organization_id = p_organization_id
    and (p_branch_id is null or e.branch_id = p_branch_id)
    and e.expense_date between p_from and p_to
  group by e.category
  order by sum(e.amount) desc;
end;
$$;

create or replace function public.report_stock_value(
  p_organization_id uuid,
  p_branch_id uuid
)
returns table (
  batch_count bigint,
  total_units bigint,
  stock_value_purchase numeric,
  stock_value_selling numeric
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
    count(*),
    coalesce(sum(b.quantity_on_hand), 0),
    coalesce(sum(b.quantity_on_hand * b.purchase_price), 0),
    coalesce(sum(b.quantity_on_hand * b.selling_price), 0)
  from public.inventory_batches b
  where b.organization_id = p_organization_id
    and (p_branch_id is null or b.branch_id = p_branch_id)
    and b.quantity_on_hand > 0;
end;
$$;

create or replace function public.report_low_stock(
  p_organization_id uuid,
  p_branch_id uuid,
  p_limit integer
)
returns table (
  medicine_id uuid,
  brand_name text,
  strength text,
  batch_no text,
  expiry_date date,
  quantity_on_hand integer,
  selling_price numeric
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
    m.id, m.brand_name, m.strength, b.batch_no, b.expiry_date,
    b.quantity_on_hand, b.selling_price
  from public.inventory_batches b
  join public.medicines m on m.id = b.medicine_id
  where b.organization_id = p_organization_id
    and (p_branch_id is null or b.branch_id = p_branch_id)
    and b.quantity_on_hand > 0
    and m.is_active
  order by b.quantity_on_hand asc, b.expiry_date asc
  limit least(greatest(p_limit, 1), 100);
end;
$$;

create or replace function public.report_expiry(
  p_organization_id uuid,
  p_branch_id uuid,
  p_bucket text
)
returns table (
  batch_id uuid,
  medicine_id uuid,
  brand_name text,
  generic_name text,
  strength text,
  batch_no text,
  expiry_date date,
  quantity_on_hand integer,
  purchase_price numeric,
  selling_price numeric,
  bucket text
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
    b.id, m.id, m.brand_name, m.generic_name, m.strength, b.batch_no,
    b.expiry_date, b.quantity_on_hand, b.purchase_price, b.selling_price,
    case
      when b.expiry_date < current_date then 'expired'
      when b.expiry_date <= current_date + 30 then '30'
      when b.expiry_date <= current_date + 60 then '60'
      when b.expiry_date <= current_date + 90 then '90'
      else 'ok'
    end
  from public.inventory_batches b
  join public.medicines m on m.id = b.medicine_id
  where b.organization_id = p_organization_id
    and (p_branch_id is null or b.branch_id = p_branch_id)
    and b.quantity_on_hand > 0
    and m.is_active
    and (
      p_bucket = 'all'
      or case
        when b.expiry_date < current_date then 'expired'
        when b.expiry_date <= current_date + 30 then '30'
        when b.expiry_date <= current_date + 60 then '60'
        when b.expiry_date <= current_date + 90 then '90'
        else 'ok'
      end = p_bucket
    )
  order by b.expiry_date asc;
end;
$$;

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------

revoke all on function public.report_sales_summary(uuid, uuid, date, date) from public;
grant execute on function public.report_sales_summary(uuid, uuid, date, date) to authenticated;
revoke all on function public.report_sales_by_day(uuid, uuid, date, date) from public;
grant execute on function public.report_sales_by_day(uuid, uuid, date, date) to authenticated;
revoke all on function public.report_profit(uuid, uuid, date, date) from public;
grant execute on function public.report_profit(uuid, uuid, date, date) to authenticated;
revoke all on function public.report_purchases_summary(uuid, uuid, date, date) from public;
grant execute on function public.report_purchases_summary(uuid, uuid, date, date) to authenticated;
revoke all on function public.report_expenses_summary(uuid, uuid, date, date) from public;
grant execute on function public.report_expenses_summary(uuid, uuid, date, date) to authenticated;
revoke all on function public.report_expenses_by_category(uuid, uuid, date, date) from public;
grant execute on function public.report_expenses_by_category(uuid, uuid, date, date) to authenticated;
revoke all on function public.report_stock_value(uuid, uuid) from public;
grant execute on function public.report_stock_value(uuid, uuid) to authenticated;
revoke all on function public.report_low_stock(uuid, uuid, integer) from public;
grant execute on function public.report_low_stock(uuid, uuid, integer) to authenticated;
revoke all on function public.report_expiry(uuid, uuid, text) from public;
grant execute on function public.report_expiry(uuid, uuid, text) to authenticated;
