import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * Static guard for migration 0013: remove_demo_data() must delete
 * demo-only sales and purchases (payments, items, then the sale /
 * purchase rows) before the demo batches — otherwise a demo sale's
 * sale_items rows block the batch delete with FK 23503 and the
 * "Remove demo data" button silently does nothing (seen live
 * 2026-11-29: test sale INV-20261129-00001 referenced demo batch
 * DEMO-001). Mixed demo/real sales and purchases must NOT be
 * touched.
 */
const migrationPath = path.resolve(
  __dirname,
  "../../supabase/migrations/0013_fix_remove_demo_data_sales.sql",
);
const sql = readFileSync(migrationPath, "utf8");

describe("Migration 0013 (static checks only — not a live-DB test)", () => {
  it("replaces remove_demo_data", () => {
    expect(sql).toContain(
      "create or replace function public.remove_demo_data(p_organization_id uuid)",
    );
  });

  it("deletes demo-only sale payments, items and sales before the batches", () => {
    const payAt = sql.indexOf("reference_type = 'sale'");
    const itemsAt = sql.indexOf("delete from public.sale_items");
    const salesAt = sql.indexOf("delete from public.sales");
    const batchesAt = sql.indexOf("delete from public.inventory_batches");
    expect(payAt).toBeGreaterThan(-1);
    expect(itemsAt).toBeGreaterThan(payAt);
    expect(salesAt).toBeGreaterThan(itemsAt);
    expect(batchesAt).toBeGreaterThan(salesAt);
  });

  it("deletes demo-only purchase payments, items and purchases too", () => {
    expect(sql).toContain("reference_type = 'purchase'");
    expect(sql).toContain("delete from public.purchase_items");
    expect(sql).toContain("delete from public.purchases");
  });

  it("only removes sales/purchases whose items are ALL demo medicines", () => {
    // The not-exists guard appears for sales and purchases: a sale
    // with any non-demo item must not match.
    const guards = sql.match(/and not exists \(/g) ?? [];
    expect(guards.length).toBeGreaterThanOrEqual(6);
    expect(sql).toContain("and m.data_source = 'demo'");
  });

  it("keeps the ledger-guard bypass and the owner/manager gate", () => {
    expect(sql).toContain("disable trigger trg_movements_no_update");
    expect(sql).toContain("enable trigger trg_movements_no_update");
    expect(sql).toContain("v_role not in ('owner', 'manager')");
    expect(sql).toContain(
      "grant execute on function public.remove_demo_data(uuid) to authenticated",
    );
  });

  it("never contains a real secret or credential", () => {
    expect(sql.toLowerCase()).not.toContain("service_role");
    expect(sql).not.toMatch(/sk-[a-z0-9]/i);
  });
});
