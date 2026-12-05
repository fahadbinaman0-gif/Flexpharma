import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * Guards for the Inventory summary cards: each card carries a
 * sub-line under the count and pill, so the cards do not look
 * empty (user, 2026-12-05: the stock screenshot's cards looked
 * blank — all white). Units for the stock statuses, the distinct
 * medicines to reorder for out of stock, and the value locked in
 * expired stock.
 */
const inventoryPage = readFileSync(
  path.resolve(__dirname, "../../src/app/(dashboard)/inventory/page.tsx"),
  "utf8",
);
const dictionary = readFileSync(
  path.resolve(__dirname, "../../src/lib/i18n/dictionary.ts"),
  "utf8",
);

describe("Inventory summary cards", () => {
  it("each status card shows a sub-line, not just a count and pill", () => {
    expect(inventoryPage).toContain("units[status] += batch.quantity_on_hand");
    expect(inventoryPage).toContain(
      "value[status] +=\n      batch.quantity_on_hand * Number(batch.purchase_price)",
    );
    expect(inventoryPage).toContain("outMedicineIds.add(batch.medicine_id)");
    expect(inventoryPage).toContain("t.inventory.unitsOnHand");
    expect(inventoryPage).toContain("t.inventory.reorderOne");
    expect(inventoryPage).toContain("t.inventory.reorderMany");
    expect(inventoryPage).toContain("t.reports.expiryValue");
    expect(inventoryPage).toContain("formatBDT(value.expired)");
    expect(inventoryPage).toContain(
      '<p className="mt-1 text-sm text-muted-foreground">{sub}</p>',
    );
    expect(dictionary).toContain("reorderOne:");
    expect(dictionary).toContain("reorderMany:");
  });
});
