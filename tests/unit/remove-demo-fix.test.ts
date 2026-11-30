import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * Static guard for migration 0011: remove_demo_data() must delete in
 * FK-safe order (movements, then batches, then medicines). Deleting
 * the medicines first always failed with a foreign-key error because
 * batches reference medicines ON DELETE RESTRICT — the "Remove demo
 * data" button silently did nothing (seen live 2026-11-29).
 */
const migrationPath = path.resolve(
  __dirname,
  "../../supabase/migrations/0011_fix_remove_demo_data.sql",
);
const sql = readFileSync(migrationPath, "utf8");

describe("Migration 0011 (static checks only — not a live-DB test)", () => {
  it("replaces remove_demo_data", () => {
    expect(sql).toContain(
      "create or replace function public.remove_demo_data(p_organization_id uuid)",
    );
  });

  it("deletes movements, then batches, then medicines — in that order", () => {
    const movementsAt = sql.indexOf("delete from public.stock_movements");
    const batchesAt = sql.indexOf("delete from public.inventory_batches");
    const medicinesAt = sql.indexOf("delete from public.medicines");
    expect(movementsAt).toBeGreaterThan(-1);
    expect(batchesAt).toBeGreaterThan(movementsAt);
    expect(medicinesAt).toBeGreaterThan(batchesAt);
  });

  it("only touches demo rows of the caller's pharmacy", () => {
    expect(sql).toContain("and m.data_source = 'demo'");
    expect(sql).toContain("organization_id = p_organization_id");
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
