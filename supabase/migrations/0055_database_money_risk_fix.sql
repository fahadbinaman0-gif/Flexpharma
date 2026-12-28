-- ===========================================================================
-- Flexpharma — migration 0055: database / money risk fix (areas A + B)
-- ===========================================================================
-- HOW TO APPLY (Fahad, by hand — this file is NOT applied by the agent):
--   1. Paste this WHOLE file verbatim into the Supabase SQL Editor and run
--      it once. Turn Intellisense OFF first (it can mangle a long paste).
--   2. Deploy the matching app build in the SAME window. The app must read
--      the *_masked views / explicit non-cost columns and the new columns
--      (sale_items.unit_cost is hidden from authenticated, sale_returns
--      cash_refund_amount / due_offset_amount, expenses.payment_method,
--      shifts cash snapshot columns) — old app code selecting * from
--      inventory_batches / purchase_items / sale_items / return items
--      will fail on the revoked cost columns until the new app is live.
--   3. Run the audit queries at the end (commented) and decide on any
--      removed-batch stock / old over-refund compensation. No history is
--      silently rewritten by this migration.
--
-- What this fixes (plan: database-money-risk-fix-plan-2026-12-28.md):
--   A. DB enforcement: module toggles + subscription lock (trial/active
--      end + an extra 7 days) enforced in RLS policies and RPC guards;
--      staff switched ON by the owner can actually work; unused direct
--      writes dropped; cost columns unreadable by non-owners via REST
--      (masked views return cost to the owner only); report RPCs null
--      COGS / profit / stock-value-at-cost / expiry cost for non-owners.
--   B. Money RPCs: full-baki reversal, discount-allocated sale returns
--      split cash-vs-due, removed batches resurrect on restock and are
--      excluded from FEFO, renewal stacking (paid days never lost),
--      shift close from the payments ledger minus cash expenses,
--      sale_items.unit_cost snapshot so COGS history cannot rewrite
--      itself, weighted-average cost when a batch is repurchased.
--
-- Exceptions kept open on purpose: close_shift by the opener (or
-- owner/manager) even when locked; owner subscription-payment submit and
-- subscription/shell reads while locked; platform-admin / service-role
-- paths untouched.
--
-- Every recreated function below is the latest body from migrations
-- 0001-0054 with only the changes noted in its section comment. No
-- function changes its return type, so no DROP FUNCTION is needed.
-- Statements are idempotent-ish (if exists / or replace / guarded
-- backfills) so a re-paste after a partial failure is safe. The whole
-- file runs in one transaction: any error rolls everything back.
-- ===========================================================================

begin;

-- ---------------------------------------------------------------------------
-- 1. Helpers: module access, subscription usability, stable error codes
-- ---------------------------------------------------------------------------
-- can_use_module mirrors src/lib/server/permissions.ts defaults:
-- owner always; manager default ON for every toggleable module; staff
-- default ON for pos.sell only. A stored owner toggle wins for
-- manager/staff. Unknown modules and non-members are false.
create or replace function public.can_use_module(
  p_organization_id uuid,
  p_module text
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select case
    when p_module not in (
      'pos.sell', 'medicines.manage', 'inventory.manage',
      'purchases.manage', 'suppliers.manage', 'customers.manage',
      'prescriptions.manage', 'appointments.manage',
      'expenses.manage', 'reports.view'
    ) then false
    else case public.organization_role(p_organization_id)
      when 'owner' then true
      when 'manager' then coalesce(
        (
          select a.enabled
          from public.organization_module_access a
          where a.organization_id = p_organization_id
            and a.role = 'manager'
            and a.module = p_module
        ),
        true
      )
      when 'staff' then coalesce(
        (
          select a.enabled
          from public.organization_module_access a
          where a.organization_id = p_organization_id
            and a.role = 'staff'
            and a.module = p_module
        ),
        p_module = 'pos.sell'
      )
      else false
    end
  end;
$$;

-- organization_usable mirrors subscriptionEnforcement() in the app:
-- trial/active is usable until its end + an extra 7 days; cancelled,
-- expired, missing end date, or no subscription row = locked.
create or replace function public.organization_usable(
  p_organization_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (
      select case s.status
        when 'trial' then
          s.trial_ends_at is not null
          and s.trial_ends_at + interval '7 days' > now()
        when 'active' then
          s.current_period_end is not null
          and s.current_period_end + interval '7 days' > now()
        else false
      end
      from public.subscriptions s
      where s.organization_id = p_organization_id
    ),
    false
  );
$$;

-- Cost visibility is owner-only and never toggleable (cost.view).
create or replace function public.can_view_cost(
  p_organization_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.organization_role(p_organization_id) = 'owner';
$$;

-- Stable machine-readable codes the app maps to friendly EN/BN text.
create or replace function public.assert_module(
  p_organization_id uuid,
  p_module text
)
returns void
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.can_use_module(p_organization_id, p_module) then
    raise exception 'module_disabled' using errcode = '42501';
  end if;
end;
$$;

create or replace function public.assert_usable(
  p_organization_id uuid
)
returns void
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.organization_usable(p_organization_id) then
    raise exception 'subscription_locked' using errcode = '42501';
  end if;
end;
$$;

revoke all on function public.can_use_module(uuid, text) from public, anon;
grant execute on function public.can_use_module(uuid, text) to authenticated;
revoke all on function public.organization_usable(uuid) from public, anon;
grant execute on function public.organization_usable(uuid) to authenticated;
revoke all on function public.can_view_cost(uuid) from public, anon;
grant execute on function public.can_view_cost(uuid) to authenticated;
revoke all on function public.assert_module(uuid, text) from public, anon;
grant execute on function public.assert_module(uuid, text) to authenticated;
revoke all on function public.assert_usable(uuid) from public, anon;
grant execute on function public.assert_usable(uuid) to authenticated;


-- ---------------------------------------------------------------------------
-- 2. New columns + backfills (old history is NOT recomputed)
-- ---------------------------------------------------------------------------
-- sale_items.unit_cost: cost snapshot at sale time. Old rows backfill
-- from the batch's CURRENT purchase price (the best available value;
-- from now on create_sale stamps the real cost and history is frozen).
alter table public.sale_items
  add column if not exists unit_cost numeric(12,2)
  check (unit_cost is null or unit_cost >= 0);
update public.sale_items si
set unit_cost = b.purchase_price
from public.inventory_batches b
where b.id = si.batch_id
  and si.unit_cost is null;
update public.sale_items set unit_cost = 0 where unit_cost is null;
alter table public.sale_items
  alter column unit_cost set default 0,
  alter column unit_cost set not null;

-- sale_returns split: refund_amount stays the discount-allocated VALUE
-- of the return (so sale_due() and the sales reports keep working);
-- cash_refund_amount is the cash actually handed back and
-- due_offset_amount is the part that cancels unpaid due instead.
-- Old rows: cash = refund_amount, offset = 0 (what the old code did).
alter table public.sale_returns
  add column if not exists cash_refund_amount numeric(12,2)
  check (cash_refund_amount is null or cash_refund_amount >= 0),
  add column if not exists due_offset_amount numeric(12,2)
  check (due_offset_amount is null or due_offset_amount >= 0);
update public.sale_returns
set cash_refund_amount = refund_amount,
    due_offset_amount = 0
where cash_refund_amount is null
   or due_offset_amount is null;
alter table public.sale_returns
  alter column cash_refund_amount set default 0,
  alter column cash_refund_amount set not null,
  alter column due_offset_amount set default 0,
  alter column due_offset_amount set not null;

-- expenses.payment_method: shift close must know which expenses took
-- cash out of the drawer. Old rows default to 'cash' (the only thing
-- the old shift math could have assumed); see the audit queries.
alter table public.expenses
  add column if not exists payment_method text not null default 'cash'
  check (payment_method in ('cash', 'bkash', 'nagad', 'card', 'other'));

-- shifts snapshot columns: what close_shift() counted, frozen at close.
-- cash_sales_total / cash_sales_count keep their names for the app but
-- now hold NET ledger cash (cash in - cash out) and its payment count.
alter table public.shifts
  add column if not exists cash_in_total numeric(12,2),
  add column if not exists cash_out_total numeric(12,2),
  add column if not exists cash_expenses_total numeric(12,2),
  add column if not exists cash_in_count integer,
  add column if not exists cash_out_count integer,
  add column if not exists cash_expenses_count integer;


-- ---------------------------------------------------------------------------
-- 3. RLS policies: module-aware reads, module + usable writes
-- ---------------------------------------------------------------------------
-- Read rules: catalogue/stock (medicines, batches) stay member + usable
-- (toggles are workflow gates; cost is the confidentiality boundary,
-- handled in section 4). Financial/patient data needs its module, with
-- cross-module allowances for the POS picker, debtors and supplier
-- history. Shell reads (organization, branches, memberships, module
-- map, subscription) stay open while locked so the owner can renew.
-- Write rules: the module AND a usable subscription. Owner-only shell
-- writes (organization settings, memberships, module toggles) stay
-- open while locked. Direct writes the app never uses are dropped:
-- purchases / purchase_items / payments / stock_movements inserts and
-- updates, organizations insert (create_pharmacy RPC only),
-- subscription_payments insert (submit RPC only — a direct insert
-- could fake a 'verified' payment).

-- organizations: shell read; insert via create_pharmacy() only.
drop policy if exists "organizations_insert_authenticated" on public.organizations;
-- (organizations_select_members and organizations_update_owner unchanged.)

-- branches: shell read; owner/manager write needs a usable subscription.
drop policy if exists "branches_insert_owner_manager" on public.branches;
create policy "branches_insert_owner_manager" on public.branches
  for insert to authenticated
  with check (
    public.organization_role(organization_id) in ('owner', 'manager')
    and public.organization_usable(organization_id)
  );
drop policy if exists "branches_update_owner_manager" on public.branches;
create policy "branches_update_owner_manager" on public.branches
  for update to authenticated
  using (
    public.organization_role(organization_id) in ('owner', 'manager')
    and public.organization_usable(organization_id)
  )
  with check (
    public.organization_role(organization_id) in ('owner', 'manager')
    and public.organization_usable(organization_id)
  );
-- (branches_select_members unchanged: shell read.)

-- medicines: member + usable read; medicines.manage write.
drop policy if exists "medicines_select_members" on public.medicines;
create policy "medicines_select_members" on public.medicines
  for select to authenticated
  using (
    public.is_organization_member(organization_id)
    and public.organization_usable(organization_id)
  );
drop policy if exists "medicines_insert_owner_manager" on public.medicines;
create policy "medicines_insert_owner_manager" on public.medicines
  for insert to authenticated
  with check (
    public.can_use_module(organization_id, 'medicines.manage')
    and public.organization_usable(organization_id)
  );
drop policy if exists "medicines_update_owner_manager" on public.medicines;
create policy "medicines_update_owner_manager" on public.medicines
  for update to authenticated
  using (
    public.can_use_module(organization_id, 'medicines.manage')
    and public.organization_usable(organization_id)
  )
  with check (
    public.can_use_module(organization_id, 'medicines.manage')
    and public.organization_usable(organization_id)
  );

-- inventory_batches: member + usable read (cost column revoked below);
-- inventory.manage write. quantity_on_hand and purchase_price column
-- privileges are revoked in section 4, so even this write policy
-- cannot move stock or cost directly.
drop policy if exists "batches_select_members" on public.inventory_batches;
create policy "batches_select_members" on public.inventory_batches
  for select to authenticated
  using (
    public.is_organization_member(organization_id)
    and public.organization_usable(organization_id)
  );
drop policy if exists "batches_insert_owner_manager" on public.inventory_batches;
create policy "batches_insert_owner_manager" on public.inventory_batches
  for insert to authenticated
  with check (
    public.can_use_module(organization_id, 'inventory.manage')
    and public.organization_usable(organization_id)
  );
drop policy if exists "batches_update_owner_manager" on public.inventory_batches;
create policy "batches_update_owner_manager" on public.inventory_batches
  for update to authenticated
  using (
    public.can_use_module(organization_id, 'inventory.manage')
    and public.organization_usable(organization_id)
  )
  with check (
    public.can_use_module(organization_id, 'inventory.manage')
    and public.organization_usable(organization_id)
  );

-- stock_movements: inventory/reports read; writes via RPCs only.
drop policy if exists "movements_select_members" on public.stock_movements;
create policy "movements_select_members" on public.stock_movements
  for select to authenticated
  using (
    (
      public.can_use_module(organization_id, 'inventory.manage')
      or public.can_use_module(organization_id, 'reports.view')
    )
    and public.organization_usable(organization_id)
  );
drop policy if exists "movements_insert_owner_manager" on public.stock_movements;

-- suppliers: suppliers/purchases/reports read (supplier history);
-- suppliers.manage write.
drop policy if exists "suppliers_select_members" on public.suppliers;
create policy "suppliers_select_members" on public.suppliers
  for select to authenticated
  using (
    (
      public.can_use_module(organization_id, 'suppliers.manage')
      or public.can_use_module(organization_id, 'purchases.manage')
      or public.can_use_module(organization_id, 'reports.view')
    )
    and public.organization_usable(organization_id)
  );
drop policy if exists "suppliers_insert_owner_manager" on public.suppliers;
create policy "suppliers_insert_owner_manager" on public.suppliers
  for insert to authenticated
  with check (
    public.can_use_module(organization_id, 'suppliers.manage')
    and public.organization_usable(organization_id)
  );
drop policy if exists "suppliers_update_owner_manager" on public.suppliers;
create policy "suppliers_update_owner_manager" on public.suppliers
  for update to authenticated
  using (
    public.can_use_module(organization_id, 'suppliers.manage')
    and public.organization_usable(organization_id)
  )
  with check (
    public.can_use_module(organization_id, 'suppliers.manage')
    and public.organization_usable(organization_id)
  );

-- purchases / purchase_items / payments: module read, RPC-only writes.
drop policy if exists "purchases_select_members" on public.purchases;
create policy "purchases_select_members" on public.purchases
  for select to authenticated
  using (
    (
      public.can_use_module(organization_id, 'purchases.manage')
      or public.can_use_module(organization_id, 'suppliers.manage')
      or public.can_use_module(organization_id, 'reports.view')
    )
    and public.organization_usable(organization_id)
  );
drop policy if exists "purchases_insert_owner_manager" on public.purchases;
drop policy if exists "purchases_update_owner_manager" on public.purchases;

drop policy if exists "purchase_items_select_members" on public.purchase_items;
create policy "purchase_items_select_members" on public.purchase_items
  for select to authenticated
  using (
    (
      public.can_use_module(organization_id, 'purchases.manage')
      or public.can_use_module(organization_id, 'suppliers.manage')
      or public.can_use_module(organization_id, 'reports.view')
    )
    and public.organization_usable(organization_id)
  );
drop policy if exists "purchase_items_insert_owner_manager" on public.purchase_items;

drop policy if exists "payments_select_members" on public.payments;
create policy "payments_select_members" on public.payments
  for select to authenticated
  using (
    (
      public.can_use_module(organization_id, 'pos.sell')
      or public.can_use_module(organization_id, 'purchases.manage')
      or public.can_use_module(organization_id, 'reports.view')
    )
    and public.organization_usable(organization_id)
  );
drop policy if exists "payments_insert_owner_manager" on public.payments;

-- subscriptions: shell read for members (unchanged policy). Payment
-- rows are owner-only to read; submit goes through the RPC only.
drop policy if exists "subscription_payments_select_members" on public.subscription_payments;
create policy "subscription_payments_select_members" on public.subscription_payments
  for select to authenticated
  using (public.organization_role(organization_id) = 'owner');
drop policy if exists "subscription_payments_insert_owner" on public.subscription_payments;

-- sales / sale_items: pos/customers(debtors)/reports read; RPC writes.
drop policy if exists "sales_select_members" on public.sales;
create policy "sales_select_members" on public.sales
  for select to authenticated
  using (
    (
      public.can_use_module(organization_id, 'pos.sell')
      or public.can_use_module(organization_id, 'customers.manage')
      or public.can_use_module(organization_id, 'reports.view')
    )
    and public.organization_usable(organization_id)
  );
drop policy if exists "sale_items_select_members" on public.sale_items;
create policy "sale_items_select_members" on public.sale_items
  for select to authenticated
  using (
    exists (
      select 1 from public.sales s
      where s.id = sale_items.sale_id
        and (
          public.can_use_module(s.organization_id, 'pos.sell')
          or public.can_use_module(s.organization_id, 'customers.manage')
          or public.can_use_module(s.organization_id, 'reports.view')
        )
        and public.organization_usable(s.organization_id)
    )
  );

-- expenses: expenses/reports read; expenses.manage insert (append-only).
drop policy if exists expenses_select_members on public.expenses;
create policy expenses_select_members on public.expenses
  for select to authenticated
  using (
    (
      public.can_use_module(organization_id, 'expenses.manage')
      or public.can_use_module(organization_id, 'reports.view')
    )
    and public.organization_usable(organization_id)
  );
drop policy if exists expenses_insert_owner_manager on public.expenses;
create policy expenses_insert_owner_manager on public.expenses
  for insert to authenticated
  with check (
    public.can_use_module(organization_id, 'expenses.manage')
    and public.organization_usable(organization_id)
    and created_by = auth.uid()
  );

-- returns: sale returns pos/reports, purchase returns
-- purchases/suppliers/reports; writes via RPCs only (as before).
drop policy if exists "sale_returns_select_members" on public.sale_returns;
create policy "sale_returns_select_members" on public.sale_returns
  for select to authenticated
  using (
    (
      public.can_use_module(organization_id, 'pos.sell')
      or public.can_use_module(organization_id, 'reports.view')
    )
    and public.organization_usable(organization_id)
  );
drop policy if exists "sale_return_items_select_members" on public.sale_return_items;
create policy "sale_return_items_select_members" on public.sale_return_items
  for select to authenticated
  using (
    exists (
      select 1 from public.sale_returns r
      where r.id = sale_return_items.sale_return_id
        and (
          public.can_use_module(r.organization_id, 'pos.sell')
          or public.can_use_module(r.organization_id, 'reports.view')
        )
        and public.organization_usable(r.organization_id)
    )
  );
drop policy if exists "purchase_returns_select_members" on public.purchase_returns;
create policy "purchase_returns_select_members" on public.purchase_returns
  for select to authenticated
  using (
    (
      public.can_use_module(organization_id, 'purchases.manage')
      or public.can_use_module(organization_id, 'suppliers.manage')
      or public.can_use_module(organization_id, 'reports.view')
    )
    and public.organization_usable(organization_id)
  );
drop policy if exists "purchase_return_items_select_members" on public.purchase_return_items;
create policy "purchase_return_items_select_members" on public.purchase_return_items
  for select to authenticated
  using (
    exists (
      select 1 from public.purchase_returns r
      where r.id = purchase_return_items.purchase_return_id
        and (
          public.can_use_module(r.organization_id, 'purchases.manage')
          or public.can_use_module(r.organization_id, 'suppliers.manage')
          or public.can_use_module(r.organization_id, 'reports.view')
        )
        and public.organization_usable(r.organization_id)
    )
  );

-- customers: customers/pos read (POS picker + debtors);
-- customers.manage write.
drop policy if exists "customers_select_members" on public.customers;
create policy "customers_select_members" on public.customers
  for select to authenticated
  using (
    (
      public.can_use_module(organization_id, 'customers.manage')
      or public.can_use_module(organization_id, 'pos.sell')
    )
    and public.organization_usable(organization_id)
  );
drop policy if exists "customers_insert_owner_manager" on public.customers;
create policy "customers_insert_owner_manager" on public.customers
  for insert to authenticated
  with check (
    public.can_use_module(organization_id, 'customers.manage')
    and public.organization_usable(organization_id)
  );
drop policy if exists "customers_update_owner_manager" on public.customers;
create policy "customers_update_owner_manager" on public.customers
  for update to authenticated
  using (
    public.can_use_module(organization_id, 'customers.manage')
    and public.organization_usable(organization_id)
  )
  with check (
    public.can_use_module(organization_id, 'customers.manage')
    and public.organization_usable(organization_id)
  );

-- shifts: owner/manager see all, staff their own (as before); the
-- opener can still read (and close) their own shift while locked.
drop policy if exists "shifts_select_members" on public.shifts;
create policy "shifts_select_members" on public.shifts
  for select to authenticated
  using (
    public.is_organization_member(organization_id)
    and (
      public.organization_role(organization_id) in ('owner', 'manager')
      or opened_by = auth.uid()
    )
    and (
      public.organization_usable(organization_id)
      or opened_by = auth.uid()
    )
  );

-- prescriptions / appointments / stock takes: existing module helpers
-- (0045/0046/0047) plus the subscription lock on every policy.
drop policy if exists "prescriptions_select_module" on public.prescriptions;
create policy "prescriptions_select_module" on public.prescriptions
  for select to authenticated
  using (
    public.can_access_prescriptions(organization_id)
    and public.organization_usable(organization_id)
  );
drop policy if exists "prescriptions_insert_module" on public.prescriptions;
create policy "prescriptions_insert_module" on public.prescriptions
  for insert to authenticated
  with check (
    public.can_access_prescriptions(organization_id)
    and public.organization_usable(organization_id)
    and created_by = auth.uid()
  );
drop policy if exists "prescriptions_update_module" on public.prescriptions;
create policy "prescriptions_update_module" on public.prescriptions
  for update to authenticated
  using (
    public.can_access_prescriptions(organization_id)
    and public.organization_usable(organization_id)
  )
  with check (
    public.can_access_prescriptions(organization_id)
    and public.organization_usable(organization_id)
  );
drop policy if exists "prescriptions_delete_owner_manager" on public.prescriptions;
create policy "prescriptions_delete_owner_manager" on public.prescriptions
  for delete to authenticated
  using (
    public.can_access_prescriptions(organization_id)
    and public.organization_usable(organization_id)
    and public.organization_role(organization_id) in ('owner', 'manager')
  );

drop policy if exists "appointments_select_module" on public.appointments;
create policy "appointments_select_module" on public.appointments
  for select to authenticated
  using (
    public.can_access_appointments(organization_id)
    and public.organization_usable(organization_id)
  );
drop policy if exists "appointments_insert_module" on public.appointments;
create policy "appointments_insert_module" on public.appointments
  for insert to authenticated
  with check (
    public.can_access_appointments(organization_id)
    and public.organization_usable(organization_id)
    and created_by = auth.uid()
  );
drop policy if exists "appointments_update_module" on public.appointments;
create policy "appointments_update_module" on public.appointments
  for update to authenticated
  using (
    public.can_access_appointments(organization_id)
    and public.organization_usable(organization_id)
  )
  with check (
    public.can_access_appointments(organization_id)
    and public.organization_usable(organization_id)
  );
drop policy if exists "appointments_delete_owner_manager" on public.appointments;
create policy "appointments_delete_owner_manager" on public.appointments
  for delete to authenticated
  using (
    public.can_access_appointments(organization_id)
    and public.organization_usable(organization_id)
    and public.organization_role(organization_id) in ('owner', 'manager')
  );

drop policy if exists "stock_takes_select_module" on public.stock_takes;
create policy "stock_takes_select_module" on public.stock_takes
  for select to authenticated
  using (
    public.can_access_stock_takes(organization_id)
    and public.organization_usable(organization_id)
  );
drop policy if exists "stock_takes_insert_module" on public.stock_takes;
create policy "stock_takes_insert_module" on public.stock_takes
  for insert to authenticated
  with check (
    public.can_access_stock_takes(organization_id)
    and public.organization_usable(organization_id)
    and created_by = auth.uid()
  );
drop policy if exists "stock_takes_update_module" on public.stock_takes;
create policy "stock_takes_update_module" on public.stock_takes
  for update to authenticated
  using (
    public.can_access_stock_takes(organization_id)
    and public.organization_usable(organization_id)
  )
  with check (
    public.can_access_stock_takes(organization_id)
    and public.organization_usable(organization_id)
  );
drop policy if exists "stock_takes_delete_draft" on public.stock_takes;
create policy "stock_takes_delete_draft" on public.stock_takes
  for delete to authenticated
  using (
    public.can_access_stock_takes(organization_id)
    and public.organization_usable(organization_id)
    and status = 'draft'
  );

drop policy if exists "stock_take_items_select_module" on public.stock_take_items;
create policy "stock_take_items_select_module" on public.stock_take_items
  for select to authenticated
  using (
    public.can_access_stock_takes(organization_id)
    and public.organization_usable(organization_id)
  );
drop policy if exists "stock_take_items_insert_draft" on public.stock_take_items;
create policy "stock_take_items_insert_draft" on public.stock_take_items
  for insert to authenticated
  with check (
    public.can_access_stock_takes(organization_id)
    and public.organization_usable(organization_id)
    and exists (
      select 1 from public.stock_takes st
      where st.id = stock_take_id
        and st.organization_id = organization_id
        and st.status = 'draft'
    )
  );
drop policy if exists "stock_take_items_update_draft" on public.stock_take_items;
create policy "stock_take_items_update_draft" on public.stock_take_items
  for update to authenticated
  using (
    public.can_access_stock_takes(organization_id)
    and public.organization_usable(organization_id)
    and exists (
      select 1 from public.stock_takes st
      where st.id = stock_take_id
        and st.organization_id = organization_id
        and st.status = 'draft'
    )
  )
  with check (
    public.can_access_stock_takes(organization_id)
    and public.organization_usable(organization_id)
  );
drop policy if exists "stock_take_items_delete_draft" on public.stock_take_items;
create policy "stock_take_items_delete_draft" on public.stock_take_items
  for delete to authenticated
  using (
    public.can_access_stock_takes(organization_id)
    and public.organization_usable(organization_id)
    and exists (
      select 1 from public.stock_takes st
      where st.id = stock_take_id
        and st.organization_id = organization_id
        and st.status = 'draft'
    )
  );

-- Prescription photos: same lock on read/upload. Delete keeps the
-- uploader cleanup exception from 0045.
drop policy if exists "prescriptions_photo_read" on storage.objects;
create policy "prescriptions_photo_read" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'prescriptions'
    and case
      when (storage.foldername(name))[1] ~
        '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
      then public.can_access_prescriptions(
          ((storage.foldername(name))[1])::uuid
        )
        and public.organization_usable(
          ((storage.foldername(name))[1])::uuid
        )
      else false
    end
  );
drop policy if exists "prescriptions_photo_upload" on storage.objects;
create policy "prescriptions_photo_upload" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'prescriptions'
    and case
      when (storage.foldername(name))[1] ~
        '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
      then public.can_access_prescriptions(
          ((storage.foldername(name))[1])::uuid
        )
        and public.organization_usable(
          ((storage.foldername(name))[1])::uuid
        )
      else false
    end
  );
drop policy if exists "prescriptions_photo_delete" on storage.objects;
create policy "prescriptions_photo_delete" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'prescriptions'
    and (
      owner = auth.uid()
      or case
        when (storage.foldername(name))[1] ~
          '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
        then public.can_access_prescriptions(
            ((storage.foldername(name))[1])::uuid
          )
          and public.organization_usable(
            ((storage.foldername(name))[1])::uuid
          )
          and public.organization_role(
            ((storage.foldername(name))[1])::uuid
          ) in ('owner', 'manager')
        else false
      end
    )
  );


-- ---------------------------------------------------------------------------
-- 4. Cost confidentiality: column privileges + masked views
-- ---------------------------------------------------------------------------
-- A column-level REVOKE alone does nothing while the role holds
-- table-level SELECT (Supabase default privileges grant it), so each
-- cost table gets table-level privileges revoked and explicit
-- non-cost column grants back. line_total is revoked where it reveals
-- cost (purchase_items, purchase_return_items: qty is known).
-- inventory_batches.quantity_on_hand is also write-revoked: stock
-- moves only through the movement ledger (RPCs), never a direct write.
-- service_role is untouched (platform-admin paths keep working).

revoke select, insert, update, delete on public.inventory_batches
  from public, anon, authenticated;
grant select (
  id, organization_id, branch_id, medicine_id, batch_no, expiry_date,
  selling_price, quantity_on_hand, created_at, updated_at, removed_at
) on public.inventory_batches to authenticated;
grant insert (
  id, organization_id, branch_id, medicine_id, batch_no, expiry_date,
  selling_price, created_at, updated_at, removed_at
) on public.inventory_batches to authenticated;
grant update (
  batch_no, expiry_date, selling_price, removed_at, updated_at
) on public.inventory_batches to authenticated;

revoke select, insert, update, delete on public.purchase_items
  from public, anon, authenticated;
grant select (
  id, purchase_id, organization_id, branch_id, medicine_id, batch_no,
  expiry_date, quantity, selling_price, created_at, quantity_returned
) on public.purchase_items to authenticated;

revoke select, insert, update, delete on public.sale_items
  from public, anon, authenticated;
grant select (
  id, sale_id, medicine_id, batch_id, batch_no, quantity, unit_price,
  line_total, created_at, quantity_returned
) on public.sale_items to authenticated;

revoke select, insert, update, delete on public.sale_return_items
  from public, anon, authenticated;
grant select (
  id, sale_return_id, sale_item_id, medicine_id, batch_id, quantity,
  unit_price, line_total, created_at
) on public.sale_return_items to authenticated;

revoke select, insert, update, delete on public.purchase_return_items
  from public, anon, authenticated;
grant select (
  id, purchase_return_id, purchase_item_id, medicine_id, batch_id,
  batch_no, quantity, created_at
) on public.purchase_return_items to authenticated;

-- Masked views run with the view owner's rights (security_invoker
-- off), so each view re-checks membership/module + usable itself and
-- returns cost columns only to the owner, null to everyone else.
create or replace view public.inventory_batches_masked
with (security_barrier = true) as
select
  b.id, b.organization_id, b.branch_id, b.medicine_id, b.batch_no,
  b.expiry_date,
  case when public.can_view_cost(b.organization_id)
    then b.purchase_price end as purchase_price,
  b.selling_price, b.quantity_on_hand, b.created_at, b.updated_at,
  b.removed_at
from public.inventory_batches b
where public.is_organization_member(b.organization_id)
  and public.organization_usable(b.organization_id);

create or replace view public.purchase_items_masked
with (security_barrier = true) as
select
  pi.id, pi.purchase_id, pi.organization_id, pi.branch_id,
  pi.medicine_id, pi.batch_no, pi.expiry_date, pi.quantity,
  case when public.can_view_cost(pi.organization_id)
    then pi.purchase_price end as purchase_price,
  pi.selling_price,
  case when public.can_view_cost(pi.organization_id)
    then pi.line_total end as line_total,
  pi.created_at, pi.quantity_returned
from public.purchase_items pi
where (
    public.can_use_module(pi.organization_id, 'purchases.manage')
    or public.can_use_module(pi.organization_id, 'suppliers.manage')
    or public.can_use_module(pi.organization_id, 'reports.view')
  )
  and public.organization_usable(pi.organization_id);

create or replace view public.sale_return_items_masked
with (security_barrier = true) as
select
  sri.id, sri.sale_return_id, sri.sale_item_id, sri.medicine_id,
  sri.batch_id, sri.quantity, sri.unit_price,
  case when public.can_view_cost(r.organization_id)
    then sri.purchase_price end as purchase_price,
  sri.line_total, sri.created_at,
  r.organization_id
from public.sale_return_items sri
join public.sale_returns r on r.id = sri.sale_return_id
where (
    public.can_use_module(r.organization_id, 'pos.sell')
    or public.can_use_module(r.organization_id, 'reports.view')
  )
  and public.organization_usable(r.organization_id);

create or replace view public.purchase_return_items_masked
with (security_barrier = true) as
select
  pri.id, pri.purchase_return_id, pri.purchase_item_id, pri.medicine_id,
  pri.batch_id, pri.batch_no, pri.quantity,
  case when public.can_view_cost(r.organization_id)
    then pri.purchase_price end as purchase_price,
  case when public.can_view_cost(r.organization_id)
    then pri.line_total end as line_total,
  pri.created_at,
  r.organization_id
from public.purchase_return_items pri
join public.purchase_returns r on r.id = pri.purchase_return_id
where (
    public.can_use_module(r.organization_id, 'purchases.manage')
    or public.can_use_module(r.organization_id, 'suppliers.manage')
    or public.can_use_module(r.organization_id, 'reports.view')
  )
  and public.organization_usable(r.organization_id);

revoke all on public.inventory_batches_masked from public, anon;
grant select on public.inventory_batches_masked to authenticated, service_role;
revoke all on public.purchase_items_masked from public, anon;
grant select on public.purchase_items_masked to authenticated, service_role;
revoke all on public.sale_return_items_masked from public, anon;
grant select on public.sale_return_items_masked to authenticated, service_role;
revoke all on public.purchase_return_items_masked from public, anon;
grant select on public.purchase_return_items_masked to authenticated, service_role;


-- ---------------------------------------------------------------------------
-- 5. Narrow cost RPCs (the only non-owner cost-adjacent answers)
-- ---------------------------------------------------------------------------
-- check_below_cost answers yes/no only — the cost itself never leaves
-- the database. True when any sellable batch of the medicine in the
-- branch costs more than the proposed unit selling price.
create or replace function public.check_below_cost(
  p_organization_id uuid,
  p_branch_id uuid,
  p_medicine_id uuid,
  p_unit_price numeric
)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;
  if not (
    public.can_use_module(p_organization_id, 'pos.sell')
    or public.can_use_module(p_organization_id, 'inventory.manage')
    or public.can_use_module(p_organization_id, 'medicines.manage')
  ) then
    raise exception 'module_disabled' using errcode = '42501';
  end if;
  perform public.assert_usable(p_organization_id);
  if p_unit_price is null or p_unit_price < 0 then
    raise exception 'Price cannot be negative';
  end if;
  return exists (
    select 1 from public.inventory_batches b
    where b.organization_id = p_organization_id
      and b.branch_id = p_branch_id
      and b.medicine_id = p_medicine_id
      and b.quantity_on_hand > 0
      and b.expiry_date >= current_date
      and b.removed_at is null
      and b.purchase_price > p_unit_price
  );
end;
$$;

-- preview_purchase_refund mirrors create_purchase_return's money math
-- (and its over-return guard) without writing anything, so the app
-- can show the refund total to purchases.manage without reading
-- per-unit cost columns.
create or replace function public.preview_purchase_refund(
  p_purchase_id uuid,
  p_items jsonb
)
returns numeric
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_purchase public.purchases%rowtype;
  v_item jsonb;
  v_purchase_item public.purchase_items%rowtype;
  v_qty integer;
  v_refund numeric(12,2) := 0;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;
  if p_items is null or jsonb_array_length(p_items) = 0 then
    raise exception 'Choose at least one item to return';
  end if;
  select * into v_purchase from public.purchases where id = p_purchase_id;
  if not found then
    raise exception 'Purchase not found';
  end if;
  perform public.assert_module(v_purchase.organization_id, 'purchases.manage');
  perform public.assert_usable(v_purchase.organization_id);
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
    v_refund := v_refund + (v_qty::numeric * v_purchase_item.purchase_price);
  end loop;
  return v_refund;
end;
$$;

-- update_batch_cost is the ONLY way to change a batch's cost after
-- creation: owner only. Past sale_items.unit_cost snapshots do not
-- move, so historical COGS is unaffected.
create or replace function public.update_batch_cost(
  p_batch_id uuid,
  p_purchase_price numeric
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_batch public.inventory_batches%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;
  if p_purchase_price is null or p_purchase_price < 0 then
    raise exception 'Purchase price cannot be negative';
  end if;
  select * into v_batch from public.inventory_batches where id = p_batch_id;
  if not found then
    raise exception 'Batch not found';
  end if;
  if not public.can_view_cost(v_batch.organization_id) then
    raise exception 'forbidden: owner only' using errcode = '42501';
  end if;
  perform public.assert_usable(v_batch.organization_id);
  update public.inventory_batches
  set purchase_price = p_purchase_price
  where id = p_batch_id;
end;
$$;

revoke all on function public.check_below_cost(uuid, uuid, uuid, numeric) from public, anon;
grant execute on function public.check_below_cost(uuid, uuid, uuid, numeric) to authenticated;
revoke all on function public.preview_purchase_refund(uuid, jsonb) from public, anon;
grant execute on function public.preview_purchase_refund(uuid, jsonb) to authenticated;
revoke all on function public.update_batch_cost(uuid, numeric) from public, anon;
grant execute on function public.update_batch_cost(uuid, numeric) to authenticated;

-- ---------------------------------------------------------------------------
-- 6. Inventory RPCs: module + usable guards, removed-batch rules
-- ---------------------------------------------------------------------------
-- add_batch (0005): inventory.manage + usable instead of owner/manager
-- (staff switched ON works). Re-adding a REMOVED batch resurrects it
-- (removed_at cleared, weighted-average cost if stock remained); an
-- active duplicate still errors instead of silently adding stock.

create or replace function public.add_batch(
  p_organization_id uuid,
  p_branch_id uuid,
  p_medicine_id uuid,
  p_batch_no text,
  p_expiry_date date,
  p_purchase_price numeric,
  p_selling_price numeric,
  p_quantity integer
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_batch_id uuid;
begin
  if v_user_id is null then
    raise exception 'Not authenticated';
  end if;
  perform public.assert_module(p_organization_id, 'inventory.manage');
  perform public.assert_usable(p_organization_id);
  if p_batch_no is null or btrim(p_batch_no) = '' then
    raise exception 'Batch number is required';
  end if;
  if p_expiry_date is null then
    raise exception 'Expiry date is required';
  end if;
  if p_quantity is null or p_quantity <= 0 then
    raise exception 'Initial quantity must be more than zero';
  end if;
  if p_purchase_price is null or p_purchase_price < 0 then
    raise exception 'Purchase price cannot be negative';
  end if;
  if p_selling_price is null or p_selling_price < 0 then
    raise exception 'Selling price cannot be negative';
  end if;

  insert into public.inventory_batches (
    organization_id, branch_id, medicine_id, batch_no,
    expiry_date, purchase_price, selling_price, quantity_on_hand
  ) values (
    p_organization_id, p_branch_id, p_medicine_id, btrim(p_batch_no),
    p_expiry_date, p_purchase_price, p_selling_price, 0
  )
  on conflict (organization_id, branch_id, medicine_id, batch_no)
  do update set
    expiry_date = excluded.expiry_date,
    selling_price = excluded.selling_price,
    purchase_price = case
      when public.inventory_batches.quantity_on_hand > 0
        then round(
          (
            public.inventory_batches.quantity_on_hand
              * public.inventory_batches.purchase_price
            + p_quantity * excluded.purchase_price
          ) / (public.inventory_batches.quantity_on_hand + p_quantity),
          2
        )
      else excluded.purchase_price
    end,
    removed_at = null
  where public.inventory_batches.removed_at is not null
  returning id into v_batch_id;
  if v_batch_id is null then
    raise exception 'This batch already exists';
  end if;

  insert into public.stock_movements (
    organization_id, branch_id, batch_id, medicine_id,
    type, qty_change, reference_type, reference_id, note, created_by
  ) values (
    p_organization_id, p_branch_id, v_batch_id, p_medicine_id,
    'ADJUSTMENT_IN', p_quantity, 'batch', v_batch_id,
    'Initial stock', v_user_id
  );

  return v_batch_id;
end;
$$;
revoke all on function public.add_batch(uuid, uuid, uuid, text, date, numeric, numeric, integer) from public, anon;
grant execute on function public.add_batch(uuid, uuid, uuid, text, date, numeric, numeric, integer) to authenticated;


-- adjust_stock (0043): inventory.manage + usable; a removed batch
-- refuses adjustment (resurrect it by re-adding / repurchasing first,
-- so stock can never become invisible again).

create or replace function public.adjust_stock(
  p_batch_id uuid,
  p_type text,
  p_quantity integer,
  p_note text default null,
  p_reason text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_batch public.inventory_batches%rowtype;
  v_qty_change integer;
  v_movement_id uuid;
begin
  if v_user_id is null then
    raise exception 'Not authenticated';
  end if;
  if p_type not in ('ADJUSTMENT_IN', 'ADJUSTMENT_OUT', 'DAMAGE', 'EXPIRED') then
    raise exception 'Invalid adjustment type';
  end if;
  if p_quantity is null or p_quantity <= 0 then
    raise exception 'Quantity must be more than zero';
  end if;
  -- The reason is required for every manual adjustment and must come
  -- from the fixed list — it is the audit trail for why stock moved.
  if p_reason is null
    or p_reason not in ('damage', 'theft', 'expiry', 'count_correction', 'other') then
    raise exception 'A reason is required for a stock adjustment';
  end if;

  select * into v_batch from public.inventory_batches where id = p_batch_id;
  if not found then
    raise exception 'Batch not found';
  end if;
  perform public.assert_module(v_batch.organization_id, 'inventory.manage');
  perform public.assert_usable(v_batch.organization_id);
  if v_batch.removed_at is not null then
    raise exception 'This batch was removed. Add it again before adjusting its stock.';
  end if;

  v_qty_change := case when p_type = 'ADJUSTMENT_IN' then p_quantity else -p_quantity end;

  insert into public.stock_movements (
    organization_id, branch_id, batch_id, medicine_id,
    type, qty_change, reference_type, reference_id, note, created_by,
    adjustment_reason
  ) values (
    v_batch.organization_id, v_batch.branch_id, v_batch.id, v_batch.medicine_id,
    p_type, v_qty_change, 'batch', v_batch.id, nullif(btrim(coalesce(p_note, '')), ''), v_user_id,
    p_reason
  ) returning id into v_movement_id;

  return v_movement_id;
end;
$$;
revoke all on function public.adjust_stock(uuid, text, integer, text, text) from public, anon;
grant execute on function public.adjust_stock(uuid, text, integer, text, text) to authenticated;


-- fefo_batches (0005): module + usable, and removed batches never sell.

create or replace function public.fefo_batches(
  p_organization_id uuid,
  p_branch_id uuid,
  p_medicine_id uuid
)
returns table (
  batch_id uuid,
  batch_no text,
  expiry_date date,
  quantity_on_hand integer,
  selling_price numeric
)
language sql
stable
security definer
set search_path = public
as $$
  select b.id, b.batch_no, b.expiry_date, b.quantity_on_hand, b.selling_price
  from public.inventory_batches b
  where b.organization_id = p_organization_id
    and b.branch_id = p_branch_id
    and b.medicine_id = p_medicine_id
    and b.quantity_on_hand > 0
    and b.expiry_date >= current_date
    and b.removed_at is null
    and (
      public.can_use_module(p_organization_id, 'pos.sell')
      or public.can_use_module(p_organization_id, 'inventory.manage')
      or public.can_use_module(p_organization_id, 'medicines.manage')
    )
    and public.organization_usable(p_organization_id)
  order by b.expiry_date asc, b.created_at asc;
$$;
revoke all on function public.fefo_batches(uuid, uuid, uuid) from public, anon;
grant execute on function public.fefo_batches(uuid, uuid, uuid) to authenticated;


-- set_default_branch (0018): owner/manager + usable.

create or replace function public.set_default_branch(p_branch_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_organization_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  select organization_id into v_organization_id
  from public.branches
  where id = p_branch_id;

  if v_organization_id is null then
    raise exception 'Branch not found in your pharmacy.' using errcode = '42501';
  end if;

  if public.organization_role(v_organization_id) not in ('owner', 'manager') then
    raise exception 'forbidden: owner or manager only' using errcode = '42501';
  end if;
  perform public.assert_usable(v_organization_id);

  update public.branches
  set is_default = false, updated_at = now()
  where organization_id = v_organization_id and is_default;

  update public.branches
  set is_default = true, updated_at = now()
  where id = p_branch_id;
end;
$$;
revoke all on function public.set_default_branch(uuid) from public, anon;
grant execute on function public.set_default_branch(uuid) to authenticated;


-- record_stock_take_applied (0046): stock-take apply also needs a
-- usable subscription (the module check was already there).

create or replace function public.record_stock_take_applied(
  p_item_id uuid,
  p_delta integer
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_item public.stock_take_items%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;
  select * into v_item from public.stock_take_items where id = p_item_id;
  if not found then
    raise exception 'Stock take item not found';
  end if;
  if not public.can_access_stock_takes(v_item.organization_id) then
    raise exception 'module_disabled' using errcode = '42501';
  end if;
  perform public.assert_usable(v_item.organization_id);
  if v_item.applied_delta is not null then
    raise exception 'Applied delta already recorded';
  end if;
  if not exists (
    select 1 from public.stock_takes st
    where st.id = v_item.stock_take_id
      and st.status = 'completed'
  ) then
    raise exception 'Stock take is not completed';
  end if;
  update public.stock_take_items
    set applied_delta = p_delta
    where id = p_item_id;
end;
$$;
revoke all on function public.record_stock_take_applied(uuid, integer) from public, anon;
grant execute on function public.record_stock_take_applied(uuid, integer) to authenticated;


-- ---------------------------------------------------------------------------
-- 7. Purchase RPCs: purchases.manage + usable (staff switched ON works)
-- ---------------------------------------------------------------------------
-- create_purchase_draft (0044): guard swap only.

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
  perform public.assert_module(p_organization_id, 'purchases.manage');
  perform public.assert_usable(p_organization_id);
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
revoke all on function public.create_purchase_draft(uuid, uuid, uuid, text, jsonb, uuid, numeric) from public, anon;
grant execute on function public.create_purchase_draft(uuid, uuid, uuid, text, jsonb, uuid, numeric) to authenticated;


-- confirm_purchase (0006): guard swap; repurchasing a removed batch
-- resurrects it; cost becomes the weighted average when stock remains
-- (old qty x old cost + new qty x new cost) / total qty, otherwise the
-- new purchase price. Selling price / expiry still follow the invoice.

create or replace function public.confirm_purchase(p_purchase_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_purchase public.purchases%rowtype;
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
  perform public.assert_module(v_purchase.organization_id, 'purchases.manage');
  perform public.assert_usable(v_purchase.organization_id);
  if v_purchase.status = 'confirmed' then
    return v_purchase.id;
  end if;
  if v_purchase.status <> 'draft' then
    raise exception 'Only a draft purchase can be confirmed';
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
      purchase_price = case
        when public.inventory_batches.quantity_on_hand > 0
          then round(
            (
              public.inventory_batches.quantity_on_hand
                * public.inventory_batches.purchase_price
              + v_item.quantity * excluded.purchase_price
            ) / (public.inventory_batches.quantity_on_hand + v_item.quantity),
            2
          )
        else excluded.purchase_price
      end,
      selling_price = excluded.selling_price,
      removed_at = null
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
revoke all on function public.confirm_purchase(uuid) from public, anon;
grant execute on function public.confirm_purchase(uuid) to authenticated;


-- record_purchase_payment (0020): guard swap, checked before any
-- money validation leaks purchase state to a non-member.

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

  select * into v_purchase from public.purchases where id = p_purchase_id for update;
  if not found then
    raise exception 'Purchase not found';
  end if;
  perform public.assert_module(v_purchase.organization_id, 'purchases.manage');
  perform public.assert_usable(v_purchase.organization_id);
  select id into v_payment_id from public.payments
    where idempotency_key = v_key;
  if found then
    return v_payment_id;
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
revoke all on function public.record_purchase_payment(uuid, text, numeric, text, uuid) from public, anon;
grant execute on function public.record_purchase_payment(uuid, text, numeric, text, uuid) to authenticated;


-- reverse_purchase (0020): guard swap, checked first.

create or replace function public.reverse_purchase(p_purchase_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_purchase public.purchases%rowtype;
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
  perform public.assert_module(v_purchase.organization_id, 'purchases.manage');
  perform public.assert_usable(v_purchase.organization_id);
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
revoke all on function public.reverse_purchase(uuid) from public, anon;
grant execute on function public.reverse_purchase(uuid) to authenticated;


-- create_purchase_return (0020): guard swap only. (Stock leaving a
-- removed batch is impossible: removed batches hold no sellable stock
-- and the quantity check below already refuses.)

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

  select * into v_purchase from public.purchases where id = p_purchase_id for update;
  if not found then
    raise exception 'Purchase not found';
  end if;
  perform public.assert_module(v_purchase.organization_id, 'purchases.manage');
  perform public.assert_usable(v_purchase.organization_id);
  -- Idempotency: a retry with the same key returns the original return.
  select id into v_existing_id from public.purchase_returns
  where idempotency_key = v_key;
  if found then
    return v_existing_id;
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
revoke all on function public.create_purchase_return(uuid, jsonb, uuid) from public, anon;
grant execute on function public.create_purchase_return(uuid, jsonb, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 8. Sale RPCs: pos.sell + usable, unit_cost snapshot, removed excluded
-- ---------------------------------------------------------------------------
-- create_sale (0041): pos.sell + usable guard (staff switched OFF pos
-- can no longer sell via RPC; staff switched ON always could);
-- FEFO and the offline shortfall both skip removed batches; every
-- sale_item stamps unit_cost from its batch at sale time.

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
  v_alloc_costs numeric[] := '{}';
  v_alloc_negative boolean[] := '{}';
  i integer;
begin
  if v_user_id is null then
    raise exception 'Not authenticated';
  end if;
  perform public.assert_module(p_organization_id, 'pos.sell');
  perform public.assert_usable(p_organization_id);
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
      select b.id, b.batch_no, b.selling_price, b.purchase_price,
        b.quantity_on_hand
      from public.inventory_batches b
      where b.organization_id = p_organization_id
        and b.branch_id = p_branch_id
        and b.medicine_id = v_medicine_id
        and b.quantity_on_hand > 0
        and b.expiry_date >= current_date
        and b.removed_at is null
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
      v_alloc_costs := array_append(v_alloc_costs, v_batch.purchase_price);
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
      select b.id, b.batch_no, b.selling_price, b.purchase_price
        into v_shortfall
      from public.inventory_batches b
      where b.organization_id = p_organization_id
        and b.branch_id = p_branch_id
        and b.medicine_id = v_medicine_id
        and b.expiry_date >= current_date
        and b.removed_at is null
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
      v_alloc_costs := array_append(v_alloc_costs, v_shortfall.purchase_price);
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
      quantity, unit_price, line_total, unit_cost
    ) values (
      v_sale_id, v_alloc_medicine_ids[i], v_alloc_batch_ids[i],
      v_alloc_batch_nos[i], v_alloc_qtys[i], v_alloc_prices[i],
      v_alloc_qtys[i] * v_alloc_prices[i], v_alloc_costs[i]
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
revoke all on function public.create_sale(uuid, uuid, jsonb, numeric, text, numeric, text, text, uuid, uuid, boolean) from public, anon;
grant execute on function public.create_sale(uuid, uuid, jsonb, numeric, text, numeric, text, text, uuid, uuid, boolean) to authenticated;


-- create_sale_with_due_customer (0052): pos.sell AND customers.manage
-- + usable, instead of owner/manager only — staff switched ON for
-- both modules can now take a one-step due sale (create_sale
-- re-checks pos.sell + usable).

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
  v_digits text;
  v_phone_norm text;
  v_customer public.customers%rowtype;
  v_reused boolean := false;
  v_sale_id uuid;
begin
  if v_user_id is null then
    raise exception 'Not authenticated';
  end if;
  perform public.assert_module(p_organization_id, 'pos.sell');
  perform public.assert_module(p_organization_id, 'customers.manage');
  perform public.assert_usable(p_organization_id);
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
revoke all on function public.create_sale_with_due_customer(uuid, uuid, jsonb, numeric, text, numeric, uuid, boolean, text, text, text) from public, anon;
grant execute on function public.create_sale_with_due_customer(uuid, uuid, jsonb, numeric, text, numeric, uuid, boolean, text, text, text) to authenticated;


-- reverse_sale (0020): pos.sell + usable; refunds only NET received
-- from the payments ledger, and only when > 0 — a full-baki sale now
-- reverses cleanly with no payment row (amount 0 violated the
-- payments CHECK before). Restock resurrects a removed batch.

create or replace function public.reverse_sale(p_sale_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_sale public.sales%rowtype;
  v_item public.sale_items%rowtype;
  v_net_received numeric(12,2);
begin
  if v_user_id is null then
    raise exception 'Not authenticated';
  end if;

  select * into v_sale from public.sales where id = p_sale_id for update;
  if not found then
    raise exception 'Sale not found';
  end if;
  perform public.assert_module(v_sale.organization_id, 'pos.sell');
  perform public.assert_usable(v_sale.organization_id);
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
    update public.inventory_batches
    set removed_at = null
    where id = v_item.batch_id and removed_at is not null;
    insert into public.stock_movements (
      organization_id, branch_id, batch_id, medicine_id,
      type, qty_change, reference_type, reference_id, created_by
    ) values (
      v_sale.organization_id, v_sale.branch_id, v_item.batch_id,
      v_item.medicine_id, 'SALE_RETURN', v_item.quantity,
      'sale', p_sale_id, v_user_id
    );
  end loop;

  select coalesce(
    sum(case when direction = 'in' then amount else -amount end), 0
  ) into v_net_received
  from public.payments
  where reference_type = 'sale' and reference_id = p_sale_id;
  if v_net_received > 0 then
    insert into public.payments (
      organization_id, branch_id, type, reference_type, reference_id,
      direction, method, amount, note, created_by
    ) values (
      v_sale.organization_id, v_sale.branch_id, 'sale', 'sale', p_sale_id,
      'out', v_sale.payment_method, v_net_received,
      'Sale reversal', v_user_id
    );
  end if;

  update public.sales set status = 'returned' where id = p_sale_id;
  return p_sale_id;
end;
$$;
revoke all on function public.reverse_sale(uuid) from public, anon;
grant execute on function public.reverse_sale(uuid) to authenticated;


-- create_sale_return (0020): pos.sell + usable; the refund is the
-- DISCOUNT-ALLOCATED value of the returned items
-- (gross x total/subtotal), split cash-vs-due: cash handed back is
-- max(0, value - due still unpaid), the rest cancels due. refund_amount
-- stores the full value so sale_due() (= total - returns - net
-- payments) and the sales reports stay correct; the payments ledger
-- only gets the cash part, and only when > 0 (full-baki return works).
-- Returned cost snapshots the sale_item's unit_cost, not today's batch
-- price. Good-condition restock resurrects a removed batch.
-- line_total on return items is the allocated value per line (rounded
-- per line; refund_amount is rounded once on the whole return).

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
  v_key uuid := coalesce(p_idempotency_key, gen_random_uuid());
  v_existing_id uuid;
  v_sale public.sales%rowtype;
  v_item jsonb;
  v_sale_item public.sale_items%rowtype;
  v_qty integer;
  v_gross numeric(12,2) := 0;
  v_refund numeric(12,2) := 0;
  v_due numeric(12,2);
  v_cash_refund numeric(12,2);
  v_due_offset numeric(12,2);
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

  select * into v_sale from public.sales where id = p_sale_id for update;
  if not found then
    raise exception 'Sale not found';
  end if;
  perform public.assert_module(v_sale.organization_id, 'pos.sell');
  perform public.assert_usable(v_sale.organization_id);
  -- Idempotency: a retry with the same key returns the original return.
  select id into v_existing_id from public.sale_returns
  where idempotency_key = v_key;
  if found then
    return v_existing_id;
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
    v_gross := v_gross + (v_qty::numeric * v_sale_item.unit_price);
  end loop;
  -- Discount-allocated value of what came back.
  v_refund := round(
    v_gross * v_sale.total / nullif(v_sale.subtotal, 0), 2
  );
  if v_refund is null or v_refund < 0 then
    raise exception 'Refund amount cannot be negative';
  end if;
  -- Cash only for the part already paid; the rest cancels due.
  v_due := greatest(coalesce(public.sale_due(p_sale_id), 0), 0);
  v_cash_refund := greatest(v_refund - v_due, 0);
  v_due_offset := v_refund - v_cash_refund;

  insert into public.sale_returns (
    organization_id, branch_id, sale_id, condition,
    refund_amount, cash_refund_amount, due_offset_amount,
    refund_method, idempotency_key, created_by
  ) values (
    v_sale.organization_id, v_sale.branch_id, p_sale_id, p_condition,
    v_refund, v_cash_refund, v_due_offset,
    v_sale.payment_method, v_key, v_user_id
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
      coalesce(v_sale_item.unit_cost, v_batch.purchase_price),
      round(
        v_qty::numeric * v_sale_item.unit_price
          * v_sale.total / nullif(v_sale.subtotal, 0),
        2
      )
    );
    update public.sale_items
    set quantity_returned = quantity_returned + v_qty
    where id = v_sale_item.id;
    -- Good condition goes back to sellable stock of the same batch.
    -- Damaged never re-enters sellable stock: no movement is written.
    if p_condition = 'good' then
      update public.inventory_batches
      set removed_at = null
      where id = v_sale_item.batch_id and removed_at is not null;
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

  if v_cash_refund > 0 then
    insert into public.payments (
      organization_id, branch_id, type, reference_type, reference_id,
      direction, method, amount, note, created_by
    ) values (
      v_sale.organization_id, v_sale.branch_id, 'sale', 'sale', p_sale_id,
      'out', v_sale.payment_method, v_cash_refund,
      'Sale return', v_user_id
    );
  end if;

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
revoke all on function public.create_sale_return(uuid, jsonb, text, uuid) from public, anon;
grant execute on function public.create_sale_return(uuid, jsonb, text, uuid) to authenticated;


-- sale_due (0025): formula unchanged (it is correct with the new
-- refund_amount semantics); read guard is now pos/customers/reports
-- + usable instead of any member. Returns null when not allowed.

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
    and (
      public.can_use_module(s.organization_id, 'pos.sell')
      or public.can_use_module(s.organization_id, 'customers.manage')
      or public.can_use_module(s.organization_id, 'reports.view')
    )
    and public.organization_usable(s.organization_id);
$$;
revoke all on function public.sale_due(uuid) from public, anon;
grant execute on function public.sale_due(uuid) to authenticated;


-- record_due_payment (0025): pos.sell OR customers.manage + usable
-- (debtors workflow and POS both collect due; staff switched ON for
-- either works).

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
  if not (
    public.can_use_module(v_sale.organization_id, 'pos.sell')
    or public.can_use_module(v_sale.organization_id, 'customers.manage')
  ) then
    raise exception 'module_disabled' using errcode = '42501';
  end if;
  perform public.assert_usable(v_sale.organization_id);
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
revoke all on function public.record_due_payment(uuid, text, numeric, text, uuid) from public, anon;
grant execute on function public.record_due_payment(uuid, text, numeric, text, uuid) to authenticated;


-- customer_balances (0025) / supplier_balances (0020): module + usable
-- read guards (empty result when not allowed). customer_balances
-- calls sale_due(), whose guard allows the same modules.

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
    and (
      public.can_use_module(p_organization_id, 'customers.manage')
      or public.can_use_module(p_organization_id, 'pos.sell')
      or public.can_use_module(p_organization_id, 'reports.view')
    )
    and public.organization_usable(p_organization_id)
  group by c.id;
$$;
revoke all on function public.customer_balances(uuid) from public, anon;
grant execute on function public.customer_balances(uuid) to authenticated;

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
    and (
      public.can_use_module(p_organization_id, 'suppliers.manage')
      or public.can_use_module(p_organization_id, 'purchases.manage')
      or public.can_use_module(p_organization_id, 'reports.view')
    )
    and public.organization_usable(p_organization_id)
  group by s.id;
$$;
revoke all on function public.supplier_balances(uuid) from public, anon;
grant execute on function public.supplier_balances(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 9. Shifts: open needs pos.sell + usable; close stays open when locked
-- ---------------------------------------------------------------------------
-- open_shift (0042): pos.sell + usable instead of any member.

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
  perform public.assert_module(v_org_id, 'pos.sell');
  perform public.assert_usable(v_org_id);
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
revoke all on function public.open_shift(uuid, numeric) from public, anon;
grant execute on function public.open_shift(uuid, numeric) to authenticated;


-- close_shift (0042): NO module/usable guard — the opener (or an
-- owner/manager) can always close, even when the subscription locks
-- mid-shift. Expected cash now comes from the payments ledger for
-- the opener on this branch in the shift window: cash in (sales +
-- due collections) minus cash out (refunds, reversals, cash purchase
-- payments) minus cash expenses recorded in the window. Mixed
-- methods never touch the drawer, so only method='cash' counts.
-- Snapshot columns freeze the counted pieces; cash_sales_total /
-- cash_sales_count keep their names and hold net ledger cash.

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
  v_cash_in numeric(12,2) := 0;
  v_cash_in_count integer := 0;
  v_cash_out numeric(12,2) := 0;
  v_cash_out_count integer := 0;
  v_cash_expenses numeric(12,2) := 0;
  v_cash_expenses_count integer := 0;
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
  select
    coalesce(sum(amount) filter (where direction = 'in'), 0),
    count(*) filter (where direction = 'in'),
    coalesce(sum(amount) filter (where direction = 'out'), 0),
    count(*) filter (where direction = 'out')
  into v_cash_in, v_cash_in_count, v_cash_out, v_cash_out_count
  from public.payments p
  where p.organization_id = v_shift.organization_id
    and p.branch_id = v_shift.branch_id
    and p.created_by = v_shift.opened_by
    and p.method = 'cash'
    and p.created_at >= v_shift.opened_at
    and p.created_at < v_closed_at;
  select
    coalesce(sum(e.amount), 0),
    count(*)
  into v_cash_expenses, v_cash_expenses_count
  from public.expenses e
  where e.organization_id = v_shift.organization_id
    and e.branch_id = v_shift.branch_id
    and e.created_by = v_shift.opened_by
    and e.payment_method = 'cash'
    and e.created_at >= v_shift.opened_at
    and e.created_at < v_closed_at;
  v_cash_total := v_cash_in - v_cash_out;
  v_cash_count := v_cash_in_count + v_cash_out_count;
  v_expected := v_shift.opening_float + v_cash_total - v_cash_expenses;
  v_variance := p_counted_cash - v_expected;
  update public.shifts
  set
    status = 'closed',
    closed_at = v_closed_at,
    cash_sales_total = v_cash_total,
    cash_sales_count = v_cash_count,
    cash_in_total = v_cash_in,
    cash_out_total = v_cash_out,
    cash_expenses_total = v_cash_expenses,
    cash_in_count = v_cash_in_count,
    cash_out_count = v_cash_out_count,
    cash_expenses_count = v_cash_expenses_count,
    counted_cash = p_counted_cash,
    expected_cash = v_expected,
    variance = v_variance
  where id = p_shift_id;
  return jsonb_build_object(
    'expected_cash', v_expected,
    'variance', v_variance,
    'cash_sales_total', v_cash_total,
    'cash_sales_count', v_cash_count,
    'cash_in_total', v_cash_in,
    'cash_out_total', v_cash_out,
    'cash_expenses_total', v_cash_expenses,
    'cash_in_count', v_cash_in_count,
    'cash_out_count', v_cash_out_count,
    'cash_expenses_count', v_cash_expenses_count
  );
end;
$$;
revoke all on function public.close_shift(uuid, numeric) from public, anon;
grant execute on function public.close_shift(uuid, numeric) to authenticated;


-- ---------------------------------------------------------------------------
-- 10. Subscription: owner submit stays open; renewal stacks
-- ---------------------------------------------------------------------------
-- submit_subscription_payment (0007): owner only, NO usable guard
-- (a locked owner must be able to pay). Status is pinned to
-- 'pending' here; the direct-insert policy that could fake a
-- 'verified' row was dropped in section 3.

create or replace function public.submit_subscription_payment(
  p_organization_id uuid,
  p_plan text,
  p_amount numeric,
  p_method text,
  p_trx_id text,
  p_note text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_payment_id uuid;
begin
  if v_user_id is null then
    raise exception 'Not authenticated';
  end if;
  if public.organization_role(p_organization_id) <> 'owner' then
    raise exception 'forbidden: pharmacy owner only' using errcode = '42501';
  end if;
  if p_plan not in ('starter', 'standard', 'professional', 'business') then
    raise exception 'Invalid plan';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'Payment amount must be more than zero';
  end if;
  if p_method not in ('bkash', 'nagad', 'bank', 'other') then
    raise exception 'Invalid payment method';
  end if;
  if p_trx_id is null or btrim(p_trx_id) = '' then
    raise exception 'Enter the transaction ID';
  end if;

  insert into public.subscription_payments (
    organization_id, plan, amount, method, trx_id, note, submitted_by,
    status
  ) values (
    p_organization_id, p_plan, p_amount, p_method, btrim(p_trx_id),
    nullif(btrim(coalesce(p_note, '')), ''), v_user_id,
    'pending'
  ) returning id into v_payment_id;
  return v_payment_id;
end;
$$;
revoke all on function public.submit_subscription_payment(uuid, text, numeric, text, text, text) from public, anon;
grant execute on function public.submit_subscription_payment(uuid, text, numeric, text, text, text) to authenticated;


-- verify_subscription_payment (0050): platform-admin path unchanged,
-- except the paid period STACKS from max(now, current end) — an
-- early renewal never loses paid days, and a first payment during
-- trial keeps the trial remainder (plan change is immediate, no
-- proration). A cancelled/expired subscription restarts from now.

create or replace function public.verify_subscription_payment(
  p_payment_id uuid,
  p_approve boolean
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin_id uuid := auth.uid();
  v_payment public.subscription_payments%rowtype;
  v_period_days int;
  v_existing public.subscriptions%rowtype;
  v_base timestamptz;
begin
  if v_admin_id is null and auth.role() <> 'service_role' then
    raise exception 'Not authenticated';
  end if;
  if not public.is_platform_admin() then
    raise exception 'forbidden: platform admin only' using errcode = '42501';
  end if;
  select * into v_payment from public.subscription_payments
    where id = p_payment_id for update;
  if not found then
    raise exception 'Payment not found';
  end if;
  if v_payment.status <> 'pending' then
    raise exception 'Only a pending payment can be verified';
  end if;
  if p_approve then
    v_period_days := greatest(1, least(365, coalesce(
      (select (value)::text::int from public.platform_settings where key = 'subscription_period_days'), 30)));
    update public.subscription_payments
      set status = 'verified', verified_by = v_admin_id, verified_at = now()
      where id = p_payment_id;
    select * into v_existing from public.subscriptions
      where organization_id = v_payment.organization_id
      for update;
    v_base := case
      when v_existing.status = 'trial'
        then greatest(now(), coalesce(v_existing.trial_ends_at, now()))
      when v_existing.status = 'active'
        then greatest(now(), coalesce(v_existing.current_period_end, now()))
      else now()
    end;
    insert into public.subscriptions (
      organization_id, plan, status, current_period_start, current_period_end
    ) values (
      v_payment.organization_id, v_payment.plan, 'active',
      now(), v_base + (v_period_days || ' days')::interval
    )
    on conflict (organization_id)
    do update set
      plan = excluded.plan,
      status = 'active',
      current_period_start = case
        when v_base > now()
          then coalesce(
            public.subscriptions.current_period_start, excluded.current_period_start
          )
        else excluded.current_period_start
      end,
      current_period_end = excluded.current_period_end;
  else
    update public.subscription_payments
      set status = 'rejected', verified_by = v_admin_id, verified_at = now()
      where id = p_payment_id;
  end if;
  return p_payment_id;
end;
$$;
revoke all on function public.verify_subscription_payment(uuid, boolean) from public, anon;
grant execute on function public.verify_subscription_payment(uuid, boolean) to authenticated, service_role;


-- ---------------------------------------------------------------------------
-- 11. Report RPCs: reports.view + usable; cost null for non-owners
-- ---------------------------------------------------------------------------
-- Staff switched ON for reports.view can read reports; COGS, gross
-- profit, stock value at cost and expiry purchase price come back
-- null for everyone except the owner. COGS uses the sale_items
-- unit_cost snapshot. Removed batches are excluded from stock
-- reports. report_profit stays owner-only.

-- report_sales_summary (0020): COGS from unit_cost snapshot;
-- cogs/gross_profit null for non-owner.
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
  v_is_owner boolean := public.can_view_cost(p_organization_id);
  v_cogs numeric;
  v_returned_cogs numeric;
  v_returns numeric;
begin
  perform public.assert_module(p_organization_id, 'reports.view');
  perform public.assert_usable(p_organization_id);
  select coalesce(sum(si.quantity * si.unit_cost), 0) into v_cogs
  from public.sale_items si
  join public.sales s2 on s2.id = si.sale_id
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
    case when v_is_owner then v_cogs - v_returned_cogs end,
    case when v_is_owner
      then coalesce(sum(s.total), 0) - v_returns - (v_cogs - v_returned_cogs)
    end
  from public.sales s
  where s.organization_id = p_organization_id
    and s.status = 'completed'
    and (p_branch_id is null or s.branch_id = p_branch_id)
    and (s.created_at at time zone 'Asia/Dhaka')::date between p_from and p_to;
end;
$$;
revoke all on function public.report_sales_summary(uuid, uuid, date, date) from public, anon;
grant execute on function public.report_sales_summary(uuid, uuid, date, date) to authenticated;

-- report_sales_by_day: guard swap (no cost columns).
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
begin
  perform public.assert_module(p_organization_id, 'reports.view');
  perform public.assert_usable(p_organization_id);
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
revoke all on function public.report_sales_by_day(uuid, uuid, date, date) from public, anon;
grant execute on function public.report_sales_by_day(uuid, uuid, date, date) to authenticated;

-- report_purchases_summary: guard swap (aggregate totals only, no per-unit cost).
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
begin
  perform public.assert_module(p_organization_id, 'reports.view');
  perform public.assert_usable(p_organization_id);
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
revoke all on function public.report_purchases_summary(uuid, uuid, date, date) from public, anon;
grant execute on function public.report_purchases_summary(uuid, uuid, date, date) to authenticated;

-- report_top_selling: guard swap (revenue only).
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
begin
  perform public.assert_module(p_organization_id, 'reports.view');
  perform public.assert_usable(p_organization_id);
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
revoke all on function public.report_top_selling(uuid, uuid, date, date, integer) from public, anon;
grant execute on function public.report_top_selling(uuid, uuid, date, date, integer) to authenticated;

-- report_payment_summary: guard swap (ledger totals only).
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
  v_received numeric;
  v_paid numeric;
  v_outstanding numeric;
begin
  perform public.assert_module(p_organization_id, 'reports.view');
  perform public.assert_usable(p_organization_id);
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
revoke all on function public.report_payment_summary(uuid, uuid, date, date) from public, anon;
grant execute on function public.report_payment_summary(uuid, uuid, date, date) to authenticated;

-- report_expenses_summary: guard swap (expenses page allowance).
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
begin
  if not (public.can_use_module(p_organization_id, 'reports.view') or public.can_use_module(p_organization_id, 'expenses.manage')) then
    raise exception 'module_disabled' using errcode = '42501';
  end if;
  perform public.assert_usable(p_organization_id);
  return query
  select coalesce(sum(e.amount), 0), count(*)
  from public.expenses e
  where e.organization_id = p_organization_id
    and (p_branch_id is null or e.branch_id = p_branch_id)
    and e.expense_date between p_from and p_to;
end;
$$;
revoke all on function public.report_expenses_summary(uuid, uuid, date, date) from public, anon;
grant execute on function public.report_expenses_summary(uuid, uuid, date, date) to authenticated;

-- report_expenses_by_category: guard swap (expenses page allowance).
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
begin
  if not (public.can_use_module(p_organization_id, 'reports.view') or public.can_use_module(p_organization_id, 'expenses.manage')) then
    raise exception 'module_disabled' using errcode = '42501';
  end if;
  perform public.assert_usable(p_organization_id);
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
revoke all on function public.report_expenses_by_category(uuid, uuid, date, date) from public, anon;
grant execute on function public.report_expenses_by_category(uuid, uuid, date, date) to authenticated;

-- report_profit (0020): owner-only kept, plus usable. It calls
-- report_sales_summary as the owner, so COGS is non-null there.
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
  perform public.assert_usable(p_organization_id);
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
revoke all on function public.report_profit(uuid, uuid, date, date) from public, anon;
grant execute on function public.report_profit(uuid, uuid, date, date) to authenticated;

-- report_stock_value (0014): stock_value_purchase null for
-- non-owner; removed batches excluded.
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
  v_is_owner boolean := public.can_view_cost(p_organization_id);
begin
  if not (
    public.can_use_module(p_organization_id, 'reports.view')
    or public.can_use_module(p_organization_id, 'inventory.manage')
  ) then
    raise exception 'module_disabled' using errcode = '42501';
  end if;
  perform public.assert_usable(p_organization_id);
  return query
  select
    count(*),
    coalesce(sum(b.quantity_on_hand), 0),
    case when v_is_owner
      then coalesce(sum(b.quantity_on_hand * b.purchase_price), 0)
    end,
    coalesce(sum(b.quantity_on_hand * b.selling_price), 0)
  from public.inventory_batches b
  where b.organization_id = p_organization_id
    and (p_branch_id is null or b.branch_id = p_branch_id)
    and b.quantity_on_hand > 0
    and b.removed_at is null;
end;
$$;
revoke all on function public.report_stock_value(uuid, uuid) from public, anon;
grant execute on function public.report_stock_value(uuid, uuid) to authenticated;

-- report_expiry (0014): purchase_price null for non-owner;
-- removed batches excluded.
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
  v_is_owner boolean := public.can_view_cost(p_organization_id);
begin
  if not (
    public.can_use_module(p_organization_id, 'reports.view')
    or public.can_use_module(p_organization_id, 'inventory.manage')
  ) then
    raise exception 'module_disabled' using errcode = '42501';
  end if;
  perform public.assert_usable(p_organization_id);
  return query
  select
    b.id, m.id, m.brand_name, m.generic_name, m.strength, b.batch_no,
    b.expiry_date, b.quantity_on_hand,
    case when v_is_owner then b.purchase_price end,
    b.selling_price,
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
    and b.removed_at is null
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
revoke all on function public.report_expiry(uuid, uuid, text) from public, anon;
grant execute on function public.report_expiry(uuid, uuid, text) to authenticated;

-- report_low_stock (0014): guard swap; removed batches excluded.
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
begin
  if not (public.can_use_module(p_organization_id, 'reports.view') or public.can_use_module(p_organization_id, 'inventory.manage')) then
    raise exception 'module_disabled' using errcode = '42501';
  end if;
  perform public.assert_usable(p_organization_id);
  return query
  select
    m.id, m.brand_name, m.strength, b.batch_no, b.expiry_date,
    b.quantity_on_hand, b.selling_price
  from public.inventory_batches b
  join public.medicines m on m.id = b.medicine_id
  where b.organization_id = p_organization_id
    and (p_branch_id is null or b.branch_id = p_branch_id)
    and b.quantity_on_hand > 0
    and b.removed_at is null
    and m.is_active
  order by b.quantity_on_hand asc, b.expiry_date asc
  limit least(greatest(p_limit, 1), 100);
end;
$$;
revoke all on function public.report_low_stock(uuid, uuid, integer) from public, anon;
grant execute on function public.report_low_stock(uuid, uuid, integer) to authenticated;

-- report_stock_summary (0022): guard swap; removed batches excluded.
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
begin
  if not (public.can_use_module(p_organization_id, 'reports.view') or public.can_use_module(p_organization_id, 'inventory.manage')) then
    raise exception 'module_disabled' using errcode = '42501';
  end if;
  perform public.assert_usable(p_organization_id);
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
    and (p_branch_id is null or b.branch_id = p_branch_id)
    and b.removed_at is null;
end;
$$;
revoke all on function public.report_stock_summary(uuid, uuid) from public, anon;
grant execute on function public.report_stock_summary(uuid, uuid) to authenticated;
-- ---------------------------------------------------------------------------
-- 12. Audit queries (comments only — run by hand after applying, then
--     Fahad decides compensation; nothing here rewrites history)
-- ---------------------------------------------------------------------------
-- (a) Removed batches still holding stock (invisible stock from before
--     this fix). Repurchasing / re-adding the batch resurrects it, or
--     adjust it back through the ledger after resurrecting:
--
--   select b.organization_id, b.branch_id, m.brand_name, b.batch_no,
--          b.quantity_on_hand, b.purchase_price, b.removed_at
--   from public.inventory_batches b
--   join public.medicines m on m.id = b.medicine_id
--   where b.removed_at is not null and b.quantity_on_hand <> 0
--   order by b.organization_id, b.removed_at;
--
-- (b) Old sale returns that over-refunded: refund_amount above the
--     discount-allocated value of the returned items (new returns
--     always equal the allocated value, so anything listed here is
--     pre-0055). excess = money handed back beyond the items' value;
--     check also whether due was ignored (cash_refund_amount was
--     backfilled = refund_amount for these rows):
--
--   select sr.id as sale_return_id, sr.organization_id, sr.sale_id,
--          sr.created_at, sr.refund_amount,
--          round(sum(sri.line_total) * s.total
--                / nullif(s.subtotal, 0), 2) as allocated_value,
--          sr.refund_amount
--            - round(sum(sri.line_total) * s.total
--                    / nullif(s.subtotal, 0), 2) as excess
--   from public.sale_returns sr
--   join public.sales s on s.id = sr.sale_id
--   join public.sale_return_items sri on sri.sale_return_id = sr.id
--   group by sr.id, sr.organization_id, sr.sale_id, sr.created_at,
--            sr.refund_amount, s.total, s.subtotal
--   having sr.refund_amount
--          > round(sum(sri.line_total) * s.total
--                  / nullif(s.subtotal, 0), 2) + 0.01
--   order by sr.created_at;
--
-- (c) Sales whose due went negative under the old return math
--     (customer was refunded cash that was still due):
--
--   select s.id as sale_id, s.organization_id, s.invoice_no,
--          s.total, s.paid_amount, public.sale_due(s.id) as due
--   from public.sales s
--   where s.status = 'completed'
--     and public.sale_due(s.id) < -0.01;
--   -- NOTE: sale_due() now needs pos/customers/reports + usable for
--   -- the caller; run as the owner, or inline its formula as admin.
--
-- (d) Old expenses assumed cash for shift math (payment_method
--     backfilled 'cash'); count them so a strange first shift
--     variance is explainable:
--
--   select organization_id, count(*), sum(amount)
--   from public.expenses
--   where created_at < now() - interval '1 day'
--   group by organization_id;
--
-- (e) Verify helpers / policies / views landed:
--
--   select proname from pg_proc
--   where pronamespace = 'public'::regnamespace
--     and proname in ('can_use_module', 'organization_usable',
--                     'assert_module', 'assert_usable', 'can_view_cost',
--                     'check_below_cost', 'preview_purchase_refund',
--                     'update_batch_cost');
--   select tablename, policyname, cmd from pg_policies
--   where schemaname = 'public' order by tablename, policyname;
--   select viewname from pg_views
--   where schemaname = 'public' and viewname like '%_masked';
--   -- Cost column must be denied for authenticated:
--   select has_column_privilege(
--     'authenticated', 'public.inventory_batches', 'purchase_price',
--     'select'
--   ) as authenticated_can_read_batch_cost;  -- expect false
-- ---------------------------------------------------------------------------

commit;
