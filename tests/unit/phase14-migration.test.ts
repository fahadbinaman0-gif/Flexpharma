import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * Static guard for the Phase 14 migration: the SQL that creates the
 * return tables and RPCs must actually be present, and the report
 * RPCs must account for returns. This does NOT prove the functions
 * work against a live database — that needs the migration run in
 * Supabase plus a live test. It only proves the migration file
 * shipped with the required statements.
 */
const migrationPath = path.resolve(
  __dirname,
  "../../supabase/migrations/0020_phase14_returns.sql",
);
const sql = readFileSync(migrationPath, "utf8");

const returnActions = readFileSync(
  path.resolve(__dirname, "../../src/lib/server/return-actions.ts"),
  "utf8",
);

describe("Phase 14 migration 0020 (static checks only — not a live-DB test)", () => {
  it("creates the four return tables with RLS and no write policies", () => {
    for (const table of [
      "sale_returns",
      "sale_return_items",
      "purchase_returns",
      "purchase_return_items",
    ]) {
      expect(sql).toContain(`create table if not exists public.${table} (`);
      expect(sql).toContain(
        `alter table public.${table} enable row level security;`,
      );
      expect(sql).toContain(`${table}_select_members`);
    }
    // Writes go through SECURITY DEFINER RPCs only — no insert /
    // update / delete policies on the return tables.
    expect(sql).not.toMatch(
      /create policy "[^"]*" on public\.(sale_returns|sale_return_items|purchase_returns|purchase_return_items)"\s+for (insert|update|delete)/,
    );
  });

  it("tracks quantity_returned on sale_items and purchase_items", () => {
    expect(sql).toContain("quantity_returned integer not null default 0");
    expect(sql).toContain("sale_items_returned_not_over_sold");
    expect(sql).toContain("purchase_items_returned_not_over_bought");
    expect(sql).toContain("check (quantity_returned <= quantity)");
  });

  it("defines create_sale_return with role, status and over-return guards", () => {
    expect(sql).toContain("function public.create_sale_return(");
    expect(sql).toContain("security definer");
    expect(sql).toContain("Only pharmacy members can return a sale");
    expect(sql).toContain("Only a completed sale can be returned");
    expect(sql).toContain("Cannot return more than was sold for this item");
    expect(sql).toContain("condition in ('good', 'damaged')");
    // Good condition restocks; damaged never re-enters sellable stock.
    expect(sql).toContain("if p_condition = 'good' then");
    expect(sql).toContain("'SALE_RETURN', v_qty,");
    // Refund payment out, by the sale's own method.
    expect(sql).toContain("'out', v_sale.payment_method, v_refund,");
    expect(sql).toContain("'Sale return'");
    // Fully returned => the sale becomes 'returned'.
    expect(sql).toContain("quantity_returned < quantity");
    expect(sql).toContain("update public.sales set status = 'returned'");
    // Idempotent on the key.
    expect(sql).toContain("where idempotency_key = v_key;");
  });

  it("defines create_purchase_return with role, status and stock guards", () => {
    expect(sql).toContain("function public.create_purchase_return(");
    expect(sql).toContain("forbidden: owner or manager only");
    expect(sql).toContain("Only a confirmed purchase can be returned");
    expect(sql).toContain("Cannot return more than was bought for this item");
    expect(sql).toContain(
      "Not enough stock left in this batch to return",
    );
    expect(sql).toContain("'PURCHASE_RETURN', -v_qty,");
    expect(sql).toContain(
      "update public.purchases set status = 'reversed'",
    );
  });

  it("makes whole reversal refuse when any item return exists", () => {
    expect(sql).toContain(
      "This sale already has returned items. Return the remaining items from the sale page instead.",
    );
    expect(sql).toContain(
      "This purchase already has returned items. Return the remaining items from the purchase page instead.",
    );
  });

  it("adds a returns column to the sales reports and fixes gross sales", () => {
    // PostgreSQL refuses CREATE OR REPLACE when a function's return
    // type changes (42P13) — the three sales reports gain a `returns`
    // column, so the migration drops them first. (Seen live: Part 4
    // of the first run failed on report_sales_summary until the
    // DROP lines were added.)
    for (const fn of [
      "report_sales_summary(uuid, uuid, date, date)",
      "report_sales_by_day(uuid, uuid, date, date)",
      "report_profit(uuid, uuid, date, date)",
    ]) {
      expect(sql).toContain(
        `drop function if exists public.${fn};`,
      );
    }
    // Gross is the pre-discount subtotal now (the old sum(total) made
    // net subtract the discount twice — total already nets it).
    expect(sql).toContain("coalesce(sum(s.subtotal), 0),");
    expect(sql).not.toMatch(
      /report_sales_summary[\s\S]*?coalesce\(sum\(s\.total\), 0\),\n    coalesce\(sum\(s\.discount\)/,
    );
    expect(sql).toContain("returns numeric,");
    expect(sql).toContain("coalesce(sum(s.total), 0) - v_returns,");
    expect(sql).toContain("v_cogs - v_returned_cogs,");
    // A fully returned sale is excluded from gross AND its refund
    // must not be subtracted again, or net would go negative.
    expect(sql).toContain("and s4.status = 'completed'");
    expect(sql).toContain("and s3.status = 'completed'");
  });

  it("makes purchase totals and supplier balances net of returns", () => {
    expect(sql).toContain("p.total - coalesce(pr.refund_total, 0)");
    expect(sql).toContain(
      "p.total - coalesce(pr.refund_total, 0) - p.paid_amount",
    );
    // The overpayment check uses the net total too.
    expect(sql).toContain(
      "v_purchase.paid_amount + p_amount > v_purchase.total - v_returned",
    );
  });

  it("revokes the new RPCs from public and grants them to authenticated", () => {
    for (const fn of [
      "create_sale_return(uuid, jsonb, text, uuid)",
      "create_purchase_return(uuid, jsonb, uuid)",
    ]) {
      expect(sql).toContain(
        `revoke all on function public.${fn} from public;`,
      );
      expect(sql).toContain(
        `grant execute on function public.${fn} to authenticated;`,
      );
    }
    expect(sql).not.toMatch(/revoke .* from authenticated/);
  });

  it("contains no service-role key or secret", () => {
    expect(sql.toLowerCase()).not.toContain("service_role");
    expect(sql).not.toContain("SUPABASE_SERVICE_ROLE_KEY");
  });
});

describe("Phase 14 return actions (static checks)", () => {
  it("gates sale returns on pos.sell and purchase returns on purchases.manage", () => {
    expect(returnActions).toContain('requirePermission("pos.sell")');
    expect(returnActions).toContain('requirePermission("purchases.manage")');
    expect(returnActions).toContain('supabase.rpc("create_sale_return"');
    expect(returnActions).toContain('supabase.rpc("create_purchase_return"');
    expect(returnActions).toContain("requireUsableSubscription()");
    // No organization_id, role or money total ever comes from the form.
    // (The anon-key NAME appears only inside the not-configured error
    // message, as in every other actions file — never a key value.)
    expect(returnActions).not.toContain('formData.get("organization');
    expect(returnActions).not.toContain('formData.get("refund');
  });
});
