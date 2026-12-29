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
const inventoryList = readFileSync(
  path.resolve(
    __dirname,
    "../../src/components/inventory/inventory-batch-list.tsx",
  ),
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
      "value[status] +=\n        batch.quantity_on_hand * Number(batch.purchase_price)",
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

  it("the expired card's cost value is owner-only — others see units (Feature 8)", () => {
    expect(inventoryPage).toContain('canPerformForOrg(membership.organization_id, role, "cost.view")');
    expect(inventoryPage).toContain("if (canViewCost) {");
    expect(inventoryPage).toContain("`${units.expired} ${t.inventory.unitsOnHand}`");
  });
});

describe("Inventory status filter", () => {
  it("the list filters by ?status=, including the dashboard attention set", () => {
    expect(inventoryPage).toContain(
      "searchParams?: Promise<{ status?: string }>",
    );
    expect(inventoryPage).toContain('rawStatus === "attention"');
    expect(inventoryPage).toContain(
      '"low_stock",\n    "out_of_stock",\n    "expired",',
    );
    // The attention label is the dashboard card's own label, so the
    // click lands on a list that says what the card said.
    expect(inventoryPage).toContain("t.dashboard.lowStockItems");
    expect(inventoryPage).toContain("visibleBatches");
    expect(inventoryPage).toContain("t.inventory.showingFilter");
    expect(inventoryPage).toContain("t.inventory.showAllBatches");
    // Empty-filter wording lives in the client batch list now.
    expect(inventoryList).toContain("t.inventory.noFilteredBatches");
    // The summary cards are the same filter, one status each.
    expect(inventoryPage).toContain("href={`/inventory?status=${status}`}");
    expect(dictionary).toContain("showingFilter:");
    expect(dictionary).toContain("showAllBatches:");
    expect(dictionary).toContain("noFilteredBatches:");
  });
});
