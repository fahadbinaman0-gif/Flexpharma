import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { batchPricesUpdateSchema } from "@/lib/validation/inventory";

const read = (rel: string) =>
  readFileSync(path.resolve(__dirname, "../..", rel), "utf8");

describe("batch edit + remove (2026-12-20)", () => {
  const batchId = "33333333-3333-4333-8333-333333333333";

  it("quantity 0 and a real expiry validate; negative/fraction/bad date refuse", () => {
    expect(
      batchPricesUpdateSchema.safeParse({
        batchId,
        sellingPrice: 15,
        quantity: 0,
        expiryDate: "2028-12-06",
      }).success,
    ).toBe(true);
    for (const bad of [
      { quantity: -1 },
      { quantity: 1.5 },
      { expiryDate: "2028-02-30" },
      { expiryDate: "06-12-2028" },
    ]) {
      expect(
        batchPricesUpdateSchema.safeParse({
          batchId,
          sellingPrice: 15,
          ...bad,
        }).success,
      ).toBe(false);
    }
  });

  it("qty edits and removal go through the ledger; batch row never deleted", () => {
    const actions = read("src/lib/server/inventory-actions.ts");
    expect(actions).toContain("export async function removeBatchAction");
    expect(actions).toContain('p_note: "Batch quantity edited"');
    expect(actions).toContain('p_note: "Batch removed"');
    expect(actions).toContain('p_reason: "count_correction"');
    expect(actions).toContain("removed_at: new Date().toISOString()");
    expect(actions).not.toContain('.from("inventory_batches")\n    .delete()');
    const remove = actions.slice(
      actions.indexOf("export async function removeBatchAction"),
    );
    expect(remove).toContain('requirePermission("inventory.manage")');
    // Stock cleared before the removed stamp, so a removed batch
    // can never sell even before migration 0053 applies.
    expect(remove.indexOf("adjust_stock")).toBeLessThan(
      remove.indexOf("removed_at:"),
    );
  });

  it("removed batches are filtered from every list, with pre-0053 fallback", () => {
    const inventory = read("src/lib/server/inventory.ts");
    expect(inventory).toContain('.is("removed_at", null)');
    expect(inventory).toContain("inventory_batches_masked");
    expect(inventory).toContain("isMissingRelation");
    const migration = read(
      "supabase/migrations/0053_batch_removed_at.sql",
    );
    expect(migration).toContain("add column if not exists removed_at");
  });

  it("dialog shows quantity, expiry, prices and a confirm remove", () => {
    const dialog = read(
      "src/components/sales/pos-medicine-edit-dialog.tsx",
    );
    expect(dialog).toContain("removeBatchAction");
    expect(dialog).toContain("confirmRemoveId");
    expect(dialog).toContain("inv.removeBatchConfirm");
    expect(dialog).toContain("batches.${batch.id}.quantity");
    expect(dialog).toContain("batches.${batch.id}.expiryDate");
    expect(dialog).toContain('type="date"');
  });
});
