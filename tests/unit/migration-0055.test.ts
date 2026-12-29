import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * Static guard for migration 0055 (database/money risk fix, areas A+B).
 * This does NOT prove the SQL works against a live database — that
 * needs the migration pasted into Supabase plus the smoke checks in
 * the plan. It only proves the migration file shipped with the
 * required helpers, policies, column privileges, RPC guards and
 * money-math statements, based on the latest bodies in 0001-0054.
 */
const migrationPath = path.resolve(
  __dirname,
  "../../supabase/migrations/0055_database_money_risk_fix.sql",
);
const sql = readFileSync(migrationPath, "utf8");

const count = (needle: string) => sql.split(needle).length - 1;

describe("Migration 0055 header and safety rails (static checks only)", () => {
  it("tells Fahad to paste verbatim with Intellisense off and deploy the app in the same window", () => {
    expect(sql).toContain("Paste this WHOLE file verbatim into the Supabase SQL Editor");
    expect(sql).toContain("Turn Intellisense OFF");
    expect(sql).toContain("Deploy the matching app build in the SAME window");
    expect(sql).toContain("NOT applied by the agent");
  });

  it("runs in one transaction and drops no function (no return type changes)", () => {
    expect(sql).toContain("\nbegin;\n");
    expect(sql.trimEnd().endsWith("commit;")).toBe(true);
    expect(sql).not.toMatch(/^drop function/im);
  });

  it("contains audit queries as comments, not live statements", () => {
    expect(sql).toContain("-- (a) Removed batches still holding stock");
    expect(sql).toContain("-- (b) Old sale returns that over-refunded");
    expect(sql).toContain("Fahad decides compensation");
    // The audit selects stay commented out.
    expect(sql).not.toMatch(/^select b\.organization_id, b\.branch_id, m\.brand_name/m);
  });
});

describe("Migration 0055 helpers (area A)", () => {
  it("can_use_module: owner always, manager default on, staff pos.sell only", () => {
    expect(sql).toContain("function public.can_use_module(");
    for (const mod of [
      "pos.sell",
      "medicines.manage",
      "inventory.manage",
      "purchases.manage",
      "suppliers.manage",
      "customers.manage",
      "prescriptions.manage",
      "appointments.manage",
      "expenses.manage",
      "reports.view",
    ]) {
      expect(sql).toContain(`'${mod}'`);
    }
    expect(sql).toContain("when 'owner' then true");
    expect(sql).toContain("p_module = 'pos.sell'");
    // A stored owner toggle wins for manager and staff.
    expect(count("from public.organization_module_access a")).toBe(2);
  });

  it("organization_usable: trial/active end plus an extra 7 days, else locked", () => {
    expect(sql).toContain("function public.organization_usable(");
    expect(sql).toContain("s.trial_ends_at + interval '7 days' > now()");
    expect(sql).toContain("s.current_period_end + interval '7 days' > now()");
    expect(sql).toContain("when 'trial' then");
    expect(sql).toContain("when 'active' then");
  });

  it("assert helpers raise the stable codes the app maps", () => {
    expect(sql).toContain("raise exception 'module_disabled' using errcode = '42501'");
    expect(sql).toContain("raise exception 'subscription_locked' using errcode = '42501'");
    expect(sql).toContain("function public.can_view_cost(");
    expect(sql).toContain("public.organization_role(p_organization_id) = 'owner'");
  });

  it("helpers are revoked from public/anon and granted to authenticated", () => {
    for (const fn of [
      "can_use_module(uuid, text)",
      "organization_usable(uuid)",
      "can_view_cost(uuid)",
      "assert_module(uuid, text)",
      "assert_usable(uuid)",
    ]) {
      expect(sql).toContain(`revoke all on function public.${fn} from public, anon;`);
      expect(sql).toContain(`grant execute on function public.${fn} to authenticated;`);
    }
  });
});

describe("Migration 0055 columns and backfills (area B)", () => {
  it("adds sale_items.unit_cost, backfills from batch price, then NOT NULL", () => {
    expect(sql).toContain("add column if not exists unit_cost numeric(12,2)");
    expect(sql).toContain("set unit_cost = b.purchase_price");
    expect(sql).toContain("alter column unit_cost set not null");
  });

  it("adds the sale-return cash/due split, old rows backfilled cash=refund, offset=0", () => {
    expect(sql).toContain("add column if not exists cash_refund_amount numeric(12,2)");
    expect(sql).toContain("add column if not exists due_offset_amount numeric(12,2)");
    expect(sql).toContain("set cash_refund_amount = refund_amount,");
    expect(sql).toContain("due_offset_amount = 0");
    expect(sql).toContain("alter column cash_refund_amount set not null");
    expect(sql).toContain("alter column due_offset_amount set not null");
  });

  it("adds expenses.payment_method and the shift snapshot columns", () => {
    expect(sql).toContain(
      "add column if not exists payment_method text not null default 'cash'",
    );
    for (const col of [
      "cash_in_total",
      "cash_out_total",
      "cash_expenses_total",
      "cash_in_count",
      "cash_out_count",
      "cash_expenses_count",
    ]) {
      expect(sql).toContain(`add column if not exists ${col}`);
    }
  });
});

describe("Migration 0055 RLS policies (area A)", () => {
  it("drops the unused direct-write policies (RPC-only writes)", () => {
    for (const stmt of [
      'drop policy if exists "purchases_insert_owner_manager" on public.purchases;',
      'drop policy if exists "purchases_update_owner_manager" on public.purchases;',
      'drop policy if exists "purchase_items_insert_owner_manager" on public.purchase_items;',
      'drop policy if exists "payments_insert_owner_manager" on public.payments;',
      'drop policy if exists "movements_insert_owner_manager" on public.stock_movements;',
      'drop policy if exists "organizations_insert_authenticated" on public.organizations;',
      // The fake-'verified' subscription payment hole.
      'drop policy if exists "subscription_payments_insert_owner" on public.subscription_payments;',
    ]) {
      expect(sql).toContain(stmt);
    }
    // ...and never recreates a write policy on those tables.
    expect(sql).not.toMatch(
      /create policy "[^"]*" on public\.(purchases|purchase_items|payments|stock_movements|subscription_payments)\s+for (insert|update|delete)/,
    );
  });

  it("write policies need the module AND a usable subscription", () => {
    for (const mod of [
      "medicines.manage",
      "inventory.manage",
      "suppliers.manage",
      "customers.manage",
      "expenses.manage",
    ]) {
      expect(sql).toContain(`public.can_use_module(organization_id, '${mod}')`);
    }
    expect(count("public.organization_usable(organization_id)")).toBeGreaterThan(20);
    // Prescriptions/appointments/stock-takes keep their 0045-0047
    // helpers and gain the lock.
    expect(sql).toContain("public.can_access_prescriptions(organization_id)");
    expect(sql).toContain("public.can_access_appointments(organization_id)");
    expect(sql).toContain("public.can_access_stock_takes(organization_id)");
  });

  it("read policies are module-aware with POS/debtor/supplier allowances", () => {
    // Sales readable by pos, customers (debtors) or reports.
    expect(sql).toContain("public.can_use_module(organization_id, 'customers.manage')");
    // Catalogue/stock reads stay member + usable.
    expect(sql).toContain(
      'create policy "medicines_select_members" on public.medicines',
    );
    expect(sql).toContain("public.is_organization_member(organization_id)");
    // Subscription payments are owner-only to read now.
    expect(sql).toContain(
      'create policy "subscription_payments_select_members" on public.subscription_payments',
    );
    expect(sql).toContain("using (public.organization_role(organization_id) = 'owner')");
  });

  it("the shift opener can still read their own shift while locked", () => {
    expect(sql).toContain('create policy "shifts_select_members" on public.shifts');
    expect(sql).toContain("or opened_by = auth.uid()");
  });
});

describe("Migration 0055 cost confidentiality (area A)", () => {
  it("revokes table privileges and grants back only non-cost columns", () => {
    for (const table of [
      "inventory_batches",
      "purchase_items",
      "sale_items",
      "sale_return_items",
      "purchase_return_items",
    ]) {
      expect(sql).toContain(
        `revoke select, insert, update, delete on public.${table}`,
      );
      expect(sql).toContain("from public, anon, authenticated;");
    }
    // No column grant anywhere includes a cost column.
    const grants = sql.match(/grant (select|insert|update) \([^)]*\)/g) ?? [];
    expect(grants.length).toBeGreaterThanOrEqual(7);
    for (const g of grants) {
      expect(g).not.toContain("purchase_price");
      expect(g).not.toContain("unit_cost");
    }
    // Stock quantity is write-revoked too (ledger only).
    const batchWrites = grants.filter(
      (g) => g.startsWith("grant insert") || g.startsWith("grant update"),
    );
    for (const g of batchWrites) {
      expect(g).not.toContain("quantity_on_hand");
    }
  });

  it("masked views return cost only to the owner and re-check access", () => {
    for (const view of [
      "inventory_batches_masked",
      "purchase_items_masked",
      "sale_return_items_masked",
      "purchase_return_items_masked",
    ]) {
      expect(sql).toContain(`create or replace view public.${view}`);
      expect(sql).toContain(`grant select on public.${view} to authenticated, service_role;`);
      expect(sql).toContain(`revoke all on public.${view} from public, anon;`);
    }
    expect(count("case when public.can_view_cost(")).toBeGreaterThanOrEqual(6);
    expect(count("security_barrier = true")).toBe(4);
  });

  it("narrow cost RPCs exist with the right guards", () => {
    expect(sql).toContain("function public.check_below_cost(");
    expect(sql).toContain("b.purchase_price > p_unit_price");
    expect(sql).toContain("function public.preview_purchase_refund(");
    expect(sql).toContain("function public.update_batch_cost(");
    expect(sql).toContain("raise exception 'forbidden: owner only' using errcode = '42501'");
    for (const fn of [
      "check_below_cost(uuid, uuid, uuid, numeric)",
      "preview_purchase_refund(uuid, jsonb)",
      "update_batch_cost(uuid, numeric)",
    ]) {
      expect(sql).toContain(`revoke all on function public.${fn} from public, anon;`);
      expect(sql).toContain(`grant execute on function public.${fn} to authenticated;`);
    }
  });

  it("report RPCs null COGS/profit/stock-value/expiry cost for non-owners", () => {
    expect(sql).toContain("case when v_is_owner then v_cogs - v_returned_cogs end");
    expect(sql).toContain("case when v_is_owner then b.purchase_price end");
    expect(sql).toContain("then coalesce(sum(b.quantity_on_hand * b.purchase_price), 0)");
    // COGS reads the snapshot, not the batch's current price.
    expect(sql).toContain("sum(si.quantity * si.unit_cost)");
    expect(sql).not.toContain("sum(si.quantity * b.purchase_price)");
    // Profit stays owner-only.
    expect(sql).toContain("raise exception 'forbidden: owner only' using errcode = '42501'");
  });
});

describe("Migration 0055 RPC guards (area A)", () => {
  it("every business RPC asserts its module and a usable subscription", () => {
    for (const mod of [
      "pos.sell",
      "customers.manage",
      "purchases.manage",
      "inventory.manage",
      "reports.view",
    ]) {
      expect(sql).toContain(`assert_module(`);
      expect(sql).toContain(`'${mod}'`);
    }
    expect(count("perform public.assert_usable(")).toBeGreaterThanOrEqual(20);
    expect(count("perform public.assert_module(")).toBeGreaterThanOrEqual(15);
  });

  it("staff switched ON is no longer blocked by owner/manager role checks", () => {
    // Only set_default_branch (owner/manager by design) keeps the old
    // message; close_shift keeps its opener/manager rule separately.
    expect(count("forbidden: owner or manager only")).toBe(1);
    expect(sql).not.toContain("Only pharmacy members can sell");
    expect(sql).not.toContain("You cannot add a new due customer");
  });

  it("exceptions stay open: close_shift and owner payment submit have no usable guard", () => {
    const closeShift = sql.slice(
      sql.indexOf("function public.close_shift("),
      sql.indexOf("function public.submit_subscription_payment("),
    );
    expect(closeShift).not.toContain("assert_usable");
    expect(closeShift).not.toContain("assert_module");
    expect(closeShift).toContain("Only the shift owner or a manager can close this shift");
    const submit = sql.slice(
      sql.indexOf("function public.submit_subscription_payment("),
      sql.indexOf("function public.verify_subscription_payment("),
    );
    expect(submit).not.toContain("assert_usable");
    expect(submit).toContain("'pending'");
  });

  it("recreated RPCs are revoked from public/anon and granted to authenticated", () => {
    for (const fn of [
      "create_sale(uuid, uuid, jsonb, numeric, text, numeric, text, text, uuid, uuid, boolean)",
      "create_sale_with_due_customer(uuid, uuid, jsonb, numeric, text, numeric, uuid, boolean, text, text, text)",
      "reverse_sale(uuid)",
      "create_sale_return(uuid, jsonb, text, uuid)",
      "create_purchase_return(uuid, jsonb, uuid)",
      "close_shift(uuid, numeric)",
      "report_sales_summary(uuid, uuid, date, date)",
    ]) {
      expect(sql).toContain(`revoke all on function public.${fn} from public, anon;`);
      expect(sql).toContain(`grant execute on function public.${fn} to authenticated;`);
    }
    // Platform-admin verify keeps its service_role grant.
    expect(sql).toContain(
      "grant execute on function public.verify_subscription_payment(uuid, boolean) to authenticated, service_role;",
    );
  });
});

describe("Migration 0055 money fixes (area B)", () => {
  it("reverse_sale refunds net received only when > 0 (full-baki reverses)", () => {
    expect(sql).toContain("sum(case when direction = 'in' then amount else -amount end)");
    expect(sql).toContain("if v_net_received > 0 then");
    expect(sql).not.toContain("'out', v_sale.payment_method, v_sale.paid_amount,");
  });

  it("sale return is discount-allocated and split cash-vs-due", () => {
    expect(sql).toContain("v_gross * v_sale.total / nullif(v_sale.subtotal, 0)");
    expect(sql).toContain("v_cash_refund := greatest(v_refund - v_due, 0);");
    expect(sql).toContain("v_due_offset := v_refund - v_cash_refund;");
    expect(sql).toContain("refund_amount, cash_refund_amount, due_offset_amount,");
    expect(sql).toContain("if v_cash_refund > 0 then");
    // Returned cost snapshots the sale-time unit_cost.
    expect(sql).toContain("coalesce(v_sale_item.unit_cost, v_batch.purchase_price)");
  });

  it("removed batches resurrect on restock, FEFO excludes them, adjust refuses", () => {
    expect(count("removed_at = null")).toBeGreaterThanOrEqual(4);
    expect(count("and b.removed_at is null")).toBeGreaterThanOrEqual(3);
    expect(sql).toContain(
      "raise exception 'This batch was removed. Add it again before adjusting its stock.';",
    );
    expect(sql).toContain("where public.inventory_batches.removed_at is not null");
    expect(sql).toContain("raise exception 'This batch already exists';");
  });

  it("create_sale stamps unit_cost per allocation", () => {
    expect(sql).toContain("v_alloc_costs numeric[] := '{}';");
    expect(sql).toContain("quantity, unit_price, line_total, unit_cost");
    expect(sql).toContain("v_alloc_qtys[i] * v_alloc_prices[i], v_alloc_costs[i]");
  });

  it("repurchase cost is weighted-average when stock remains", () => {
    expect(count("public.inventory_batches.quantity_on_hand > 0")).toBeGreaterThanOrEqual(2);
    expect(sql).toContain("+ v_item.quantity * excluded.purchase_price");
    expect(sql).toContain("+ p_quantity * excluded.purchase_price");
  });

  it("renewal stacks from max(now, current end / trial end)", () => {
    expect(sql).toContain("greatest(now(), coalesce(v_existing.trial_ends_at, now()))");
    expect(sql).toContain("greatest(now(), coalesce(v_existing.current_period_end, now()))");
    expect(sql).toContain("v_base + (v_period_days || ' days')::interval");
  });

  it("close_shift counts the payments ledger minus cash expenses", () => {
    expect(sql).toContain("from public.payments p");
    expect(sql).toContain("and p.method = 'cash'");
    expect(sql).toContain("and p.created_by = v_shift.opened_by");
    expect(sql).toContain("from public.expenses e");
    expect(sql).toContain("and e.payment_method = 'cash'");
    expect(sql).toContain(
      "v_expected := v_shift.opening_float + v_cash_total - v_cash_expenses;",
    );
    expect(sql).toContain("cash_in_total = v_cash_in,");
    expect(sql).toContain("cash_expenses_total = v_cash_expenses,");
    // The old same-shift cash-sales-only math is gone.
    expect(sql).not.toContain("coalesce(sum(s.paid_amount), 0)");
  });
});
