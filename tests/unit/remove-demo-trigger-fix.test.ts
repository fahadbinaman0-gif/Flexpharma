import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * Static guard for migration 0012: remove_demo_data() must disable
 * the append-only ledger trigger (trg_movements_no_update) for its
 * own transaction and re-enable it, otherwise deleting the demo
 * movements raises 'stock movements are append-only' and the
 * "Remove demo data" button silently does nothing (seen live
 * 2026-11-29, after migration 0011 fixed only the delete order).
 */
const migrationPath = path.resolve(
  __dirname,
  "../../supabase/migrations/0012_fix_remove_demo_data_trigger.sql",
);
const sql = readFileSync(migrationPath, "utf8");

describe("Migration 0012 (static checks only — not a live-DB test)", () => {
  it("replaces remove_demo_data", () => {
    expect(sql).toContain(
      "create or replace function public.remove_demo_data(p_organization_id uuid)",
    );
  });

  it("disables the ledger guard before the deletes and re-enables it after", () => {
    const disableAt = sql.indexOf("disable trigger trg_movements_no_update");
    const movementsAt = sql.indexOf("delete from public.stock_movements");
    const enableAt = sql.indexOf("enable trigger trg_movements_no_update");
    expect(disableAt).toBeGreaterThan(-1);
    expect(movementsAt).toBeGreaterThan(disableAt);
    expect(enableAt).toBeGreaterThan(movementsAt);
  });

  it("still deletes movements, then batches, then medicines", () => {
    const movementsAt = sql.indexOf("delete from public.stock_movements");
    const batchesAt = sql.indexOf("delete from public.inventory_batches");
    const medicinesAt = sql.indexOf("delete from public.medicines");
    expect(batchesAt).toBeGreaterThan(movementsAt);
    expect(medicinesAt).toBeGreaterThan(batchesAt);
  });

  it("keeps the owner/manager gate and the authenticated grant", () => {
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
