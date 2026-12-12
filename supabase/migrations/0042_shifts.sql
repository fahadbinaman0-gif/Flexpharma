-- ---------------------------------------------------------------------------
-- 0042 — Shift float + cash variance (POS)
-- ---------------------------------------------------------------------------
-- Modelled on PharmaTrack's shift cash-up: a staff member opens a
-- shift with an opening cash float, sells at the counter, then
-- closes the shift by counting the drawer. The system computes
--   expected cash = opening float + cash sales in the shift window
--   variance     = counted cash - expected cash
-- and stores both on the closed shift, so the owner can see at a
-- glance whether a shift came out over, short, or exact.
--
-- A sale belongs to a shift by time window (opened_at -> closed_at),
-- branch, and seller (sold_by = opened_by). Only CASH sales count:
-- bKash / Nagad / card sales never enter the drawer. Cash paid on a
-- part-payment (baki) sale counts as the paid_amount that went into
-- the drawer. Returns and expenses are NOT in the variance maths —
-- the app has no shift-scoped refund/expense record, so the POS
-- says so plainly next to the close form instead of pretending.
-- (A cash refund on a return therefore shows as an over/short
-- variance the owner can reconcile from the returns list.)
--
-- One open shift per user per branch (partial unique index), so a
-- second "Open shift" tap cannot split one counter session in two.
-- All writes go through the SECURITY DEFINER RPCs below, so there
-- is no insert/update/delete policy — like sales, which only the
-- create_sale / reverse_sale RPCs write.
--
-- NOTE: sales synced from the offline queue carry created_at = the
-- sync time, not the counter time, so a sale rung up offline and
-- synced after the shift closed is not attributed to that shift.
-- ---------------------------------------------------------------------------

create table if not exists public.shifts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  branch_id uuid not null references public.branches (id) on delete cascade,
  opened_by uuid references auth.users (id) on delete set null,
  -- Snapshot of the opener's display name at open time: profiles
  -- are self-read-only (migration 0001), so a Manager viewing
  -- another member's shift could not otherwise see who opened it.
  opened_by_name text,
  status text not null default 'open'
    check (status in ('open', 'closed')),
  opened_at timestamptz not null default now(),
  closed_at timestamptz,
  opening_float numeric(12,2) not null default 0 check (opening_float >= 0),
  -- Snapshot of the cash sales in the shift window, written by
  -- close_shift() at close time: the audit trail for the expected
  -- figure, so a later sale can never rewrite a closed shift.
  cash_sales_total numeric(12,2),
  cash_sales_count integer,
  counted_cash numeric(12,2) check (counted_cash is null or counted_cash >= 0),
  expected_cash numeric(12,2),
  variance numeric(12,2),
  created_at timestamptz not null default now(),
  constraint shifts_closed_needs_closed_at
    check (status = 'open' or closed_at is not null),
  constraint shifts_closed_needs_amounts
    check (
      status = 'open'
      or (
        counted_cash is not null
        and expected_cash is not null
        and variance is not null
      )
    )
);

create index if not exists idx_shifts_organization_id
  on public.shifts (organization_id);
create index if not exists idx_shifts_branch_opened
  on public.shifts (branch_id, opened_at desc);
create index if not exists idx_shifts_opened_by
  on public.shifts (opened_by, opened_at desc);

-- One open shift per user per branch.
create unique index if not exists idx_shifts_one_open_per_user_branch
  on public.shifts (organization_id, branch_id, opened_by)
  where status = 'open';

-- ---------------------------------------------------------------------------
-- Row Level Security: members read shifts; Owner/Manager see every
-- staff member's shifts, Staff see only their own. Writes go through
-- the RPCs below.
-- ---------------------------------------------------------------------------
alter table public.shifts enable row level security;

drop policy if exists "shifts_select_members" on public.shifts;
create policy "shifts_select_members" on public.shifts
  for select using (
    public.is_organization_member(organization_id)
    and (
      public.organization_role(organization_id) in ('owner', 'manager')
      or opened_by = auth.uid()
    )
  );

-- ---------------------------------------------------------------------------
-- RPC: open_shift — open a shift with an opening float.
-- ---------------------------------------------------------------------------
create or replace function public.open_shift(
  p_branch_id uuid,
  p_opening_float numeric default 0
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_org_id uuid;
  v_role text;
  v_shift_id uuid;
begin
  if v_user_id is null then
    raise exception 'Not authenticated';
  end if;
  if p_opening_float is null or p_opening_float < 0 then
    raise exception 'Opening float cannot be negative';
  end if;
  select b.organization_id into v_org_id
  from public.branches b
  where b.id = p_branch_id;
  if v_org_id is null then
    raise exception 'Branch not found in your pharmacy';
  end if;
  v_role := public.organization_role(v_org_id);
  if v_role is null or v_role not in ('owner', 'manager', 'staff') then
    raise exception 'Only pharmacy members can open a shift';
  end if;
  if exists (
    select 1 from public.shifts s
    where s.organization_id = v_org_id
      and s.branch_id = p_branch_id
      and s.opened_by = v_user_id
      and s.status = 'open'
  ) then
    raise exception 'You already have an open shift on this branch';
  end if;
  insert into public.shifts (
    organization_id, branch_id, opened_by, opened_by_name, status, opening_float
  ) values (
    v_org_id, p_branch_id, v_user_id,
    (select p.full_name from public.profiles p where p.id = v_user_id),
    'open', p_opening_float
  ) returning id into v_shift_id;
  return v_shift_id;
end;
$$;

revoke all on function public.open_shift(uuid, numeric) from public;
grant execute on function public.open_shift(uuid, numeric) to authenticated;

-- ---------------------------------------------------------------------------
-- RPC: close_shift — close a shift with the counted drawer cash.
-- The caller must be the shift's opener or an Owner/Manager.
-- Expected cash = opening float + cash sales (completed, payment
-- 'cash', sold by the opener, on this branch, created in
-- [opened_at, closed_at)). Variance = counted - expected.
-- Returns the closing figures as JSONB so the counter sees the
-- variance at once. The figures are snapshotted on the row: a
-- later sale can never rewrite a closed shift.
-- ---------------------------------------------------------------------------
create or replace function public.close_shift(
  p_shift_id uuid,
  p_counted_cash numeric
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_role text;
  v_shift public.shifts%rowtype;
  v_closed_at timestamptz := now();
  v_cash_total numeric(12,2) := 0;
  v_cash_count integer := 0;
  v_expected numeric(12,2);
  v_variance numeric(12,2);
begin
  if v_user_id is null then
    raise exception 'Not authenticated';
  end if;
  if p_counted_cash is null or p_counted_cash < 0 then
    raise exception 'Counted cash cannot be negative';
  end if;
  select * into v_shift
  from public.shifts s
  where s.id = p_shift_id
  for update;
  if not found then
    raise exception 'Shift not found in your pharmacy';
  end if;
  if v_shift.status <> 'open' then
    raise exception 'This shift is already closed';
  end if;
  v_role := public.organization_role(v_shift.organization_id);
  if v_role is null then
    raise exception 'Only pharmacy members can close a shift';
  end if;
  if v_shift.opened_by <> v_user_id
    and v_role not in ('owner', 'manager')
  then
    raise exception 'Only the shift owner or a manager can close this shift';
  end if;
  -- Cash sales in the shift window, by the opener, on this branch.
  -- paid_amount is the cash that went into the drawer: a part-paid
  -- (baki) cash sale counts as its paid amount, not its total.
  select
    coalesce(sum(s.paid_amount), 0),
    count(*)
  into v_cash_total, v_cash_count
  from public.sales s
  where s.organization_id = v_shift.organization_id
    and s.branch_id = v_shift.branch_id
    and s.sold_by = v_shift.opened_by
    and s.status = 'completed'
    and s.payment_method = 'cash'
    and s.created_at >= v_shift.opened_at
    and s.created_at < v_closed_at;
  v_expected := v_shift.opening_float + v_cash_total;
  v_variance := p_counted_cash - v_expected;
  update public.shifts
  set
    status = 'closed',
    closed_at = v_closed_at,
    cash_sales_total = v_cash_total,
    cash_sales_count = v_cash_count,
    counted_cash = p_counted_cash,
    expected_cash = v_expected,
    variance = v_variance
  where id = p_shift_id;
  return jsonb_build_object(
    'expected_cash', v_expected,
    'variance', v_variance,
    'cash_sales_total', v_cash_total,
    'cash_sales_count', v_cash_count
  );
end;
$$;

revoke all on function public.close_shift(uuid, numeric) from public;
grant execute on function public.close_shift(uuid, numeric) to authenticated;
