import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * Last-batch selling price pre-fill (user, 2026-12-08): when the
 * catalog has no price, the Add stock dialog pre-fills the selling
 * price from the pharmacy's own latest batch of the same medicine,
 * so the shopkeeper only changes it when the market price moved.
 * A catalog price still wins; a typed price is never overwritten.
 */
const actions = readFileSync(
  path.resolve(
    __dirname,
    "../../src/lib/server/inventory-actions.ts",
  ),
  "utf8",
);
const dialog = readFileSync(
  path.resolve(
    __dirname,
    "../../src/components/medicines/add-stock-button.tsx",
  ),
  "utf8",
);

describe("Last selling price pre-fill", () => {
  it("has a server action returning the latest batch selling price", () => {
    expect(actions).toContain("getLastSellingPriceAction");
    expect(actions).toContain('from("inventory_batches")');
    expect(actions).toContain('.order("created_at", { ascending: false })');
    expect(actions).toContain(".limit(1)");
    expect(actions).toContain("findCatalogMedicineId");
  });

  it("fetches the last price only when the catalog has none", () => {
    expect(dialog).toContain("getLastSellingPriceAction");
    expect(dialog).toContain("if (entry.retail_price === null) {");
    // The catalog price still pre-fills when it exists.
    expect(dialog).toContain(
      'sellingPrice:\n        entry.retail_price === null ? "" : String(entry.retail_price),',
    );
  });

  it("never overwrites a price the shopkeeper already typed", () => {
    expect(dialog).toContain(
      'if (String(getValues("sellingPrice") ?? "") !== "") return;',
    );
    expect(dialog).toContain('setValue("sellingPrice", String(price))');
  });
});
