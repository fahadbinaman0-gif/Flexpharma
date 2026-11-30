import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * Static guard for the Phase 3 migration: the SQL that creates the
 * medicine catalogue, the batch ledger and the FEFO suggestion must
 * actually be present. This does NOT prove the tables, triggers or
 * functions work against a live database — that needs the migration
 * run in Supabase plus a live test. It only proves the migration file
 * shipped with the required statements.
 */
const migrationPath = path.resolve(
  __dirname,
  "../../supabase/migrations/0005_phase3_inventory.sql",
);
const sql = readFileSync(migrationPath, "utf8");

describe("Phase 3 migration 0005 (static checks only — not a live-DB test)", () => {
  it("creates medicines, inventory_batches and stock_movements", () => {
    expect(sql).toContain("create table if not exists public.medicines");
    expect(sql).toContain("create table if not exists public.inventory_batches");
    expect(sql).toContain("create table if not exists public.stock_movements");
  });

  it("enables RLS on all three tables", () => {
    for (const table of ["medicines", "inventory_batches", "stock_movements"]) {
      expect(sql).toContain(`alter table public.${table} enable row level security`);
    }
  });

  it("stores money as NUMERIC and forbids negative stock", () => {
    expect(sql).toContain("purchase_price numeric(12,2)");
    expect(sql).toContain("selling_price numeric(12,2)");
    expect(sql).toContain("quantity_on_hand integer not null default 0 check (quantity_on_hand >= 0)");
  });

  it("covers all nine stock movement types", () => {
    for (const type of [
      "PURCHASE",
      "SALE",
      "SALE_RETURN",
      "PURCHASE_RETURN",
      "ADJUSTMENT_IN",
      "ADJUSTMENT_OUT",
      "DAMAGE",
      "EXPIRED",
      "BRANCH_TRANSFER",
    ]) {
      expect(sql).toContain(`'${type}'`);
    }
  });

  it("keeps the ledger append-only", () => {
    expect(sql).toContain("forbid_movement_change");
    expect(sql).toContain("before update or delete on public.stock_movements");
    expect(sql).not.toContain("movements_update");
    expect(sql).not.toContain("movements_delete");
  });

  it("applies movements to batch stock and refuses negative stock", () => {
    expect(sql).toContain("apply_stock_movement");
    expect(sql).toContain("stock cannot go below zero");
  });

  it("defines add_batch, adjust_stock, fefo_batches and remove_demo_data as SECURITY DEFINER", () => {
    for (const fn of ["add_batch", "adjust_stock", "fefo_batches", "remove_demo_data"]) {
      expect(sql).toContain(`function public.${fn}(`);
    }
    expect(sql.match(/security definer/g)?.length).toBeGreaterThanOrEqual(4);
  });

  it("lets adjust_stock only record manual adjustment types", () => {
    expect(sql).toContain(
      "p_type not in ('ADJUSTMENT_IN', 'ADJUSTMENT_OUT', 'DAMAGE', 'EXPIRED')",
    );
  });

  it("lets fefo_batches only suggest unexpired batches with stock", () => {
    expect(sql).toContain("quantity_on_hand > 0");
    expect(sql).toContain("expiry_date >= current_date");
    expect(sql).toContain("order by b.expiry_date asc");
  });

  it("never contains a real secret or credential", () => {
    expect(sql.toLowerCase()).not.toContain("service_role");
    expect(sql).not.toMatch(/sk-[a-z0-9]/i);
  });
});
