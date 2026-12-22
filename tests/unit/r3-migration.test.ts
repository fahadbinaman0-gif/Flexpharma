import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

const root = path.resolve(__dirname, "../..");
const read = (rel: string) => readFileSync(path.join(root, rel), "utf8");

/**
 * Static guard for the R3 migration: min_stock must exist on the
 * medicines table, the stock summary must use each medicine's own
 * minimum, and the medicine create/update path must carry the field
 * end to end. The live run of the migration is verified separately.
 */
describe("R3 min stock (migration 0022)", () => {
  it("adds min_stock to medicines with default 10", () => {
    const sql = read("supabase/migrations/0022_r3_min_stock.sql");
    expect(sql).toContain("add column if not exists min_stock");
    expect(sql).toContain("default 10");
    expect(sql).toContain("check (min_stock >= 0)");
  });

  it("rewrites report_stock_summary around the medicine's own minimum", () => {
    const sql = read("supabase/migrations/0022_r3_min_stock.sql");
    expect(sql).toContain("join public.medicines m on m.id = b.medicine_id");
    expect(sql).toContain("b.quantity_on_hand between 1 and m.min_stock");
    expect(sql).toContain("b.quantity_on_hand > m.min_stock");
  });

  it("carries minStock through the medicine form and both actions", () => {
    const form = read("src/components/inventory/medicine-form.tsx");
    expect(form).toContain("minStock");
    const actions = read("src/lib/server/inventory-actions.ts");
    expect(actions).toContain('minStock: formData.get("minStock")');
    expect(actions).toContain("min_stock: parsed.data.minStock");
  });

  it("shows min_stock on the inventory list and uses one stock rule", () => {
    const page = read("src/app/(dashboard)/inventory/page.tsx");
    const list = read("src/components/inventory/inventory-batch-list.tsx");
    expect(list).toContain("t.inventory.minStock");
    expect(page).toContain("stockStatus(");
    const expiry = read("src/app/(dashboard)/reports/expiry/page.tsx");
    expect(expiry).toContain("t.reports.urgent");
    expect(expiry).toContain("t.reports.expiryValue");
  });
});
