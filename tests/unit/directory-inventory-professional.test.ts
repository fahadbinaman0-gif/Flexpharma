import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

const read = (rel: string) =>
  readFileSync(path.resolve(__dirname, "../..", rel), "utf8");

const row = read("src/components/directory/catalog-medicine-row.tsx");
const directorySearch = read("src/components/directory/directory-search.tsx");
const catalogSearch = read("src/components/medicines/catalog-live-search.tsx");
const inventoryPage = read("src/app/(dashboard)/inventory/page.tsx");
const inventoryList = read(
  "src/components/inventory/inventory-batch-list.tsx",
);
const inventoryDetail = read("src/app/(dashboard)/inventory/[id]/page.tsx");
const dictionary = read("src/lib/i18n/dictionary.ts");

describe("Directory + Inventory professional (owner 2026-12-20)", () => {
  it("catalog row: icon+form tile, strength once, short company, price chip", () => {
    expect(row).toContain("splitMedicineDisplayName");
    expect(row).toContain("shortCompanyName");
    expect(row).toContain("shortDosageFormLabel");
    expect(row).toContain("dosageFormIcon");
    expect(row).toContain("formatBDTCompact");
    expect(row).toContain("DirectoryListRow");
  });

  it("directory + catalog search use the shared row, no tables", () => {
    expect(directorySearch).toContain("CatalogMedicineRow");
    expect(catalogSearch).toContain("CatalogMedicineRow");
    expect(catalogSearch).not.toContain("<table");
    for (const page of [
      "src/app/(dashboard)/directory/brands/page.tsx",
      "src/app/(dashboard)/directory/generics/page.tsx",
      "src/app/(dashboard)/directory/companies/page.tsx",
      "src/app/(dashboard)/directory/forms/page.tsx",
      "src/app/(dashboard)/directory/brands/[brand]/page.tsx",
      "src/app/(dashboard)/directory/generics/[name]/page.tsx",
      "src/app/(dashboard)/directory/companies/[name]/page.tsx",
      "src/app/(dashboard)/medicines/catalog/[id]/page.tsx",
    ]) {
      expect(read(page), page).not.toContain("<table");
    }
  });

  it("inventory: search + filter chips, POS-shaped batch rows", () => {
    expect(inventoryList).toContain("t.inventory.searchBatchesPlaceholder");
    expect(inventoryList).toContain("t.inventory.expiringSoon");
    expect(inventoryList).toContain("splitMedicineDisplayName");
    expect(inventoryList).toContain("shortBatchNo");
    expect(inventoryList).toContain("stripPrice(batch.sellingPrice, pieces)");
    expect(inventoryList).not.toContain("<table");
    expect(inventoryPage).toContain("InventoryBatchList");
    expect(inventoryPage).toContain('rawStatus === "expiring"');
  });

  it("cost never crosses to the inventory client list", () => {
    expect(inventoryList).not.toContain("purchasePrice");
    expect(inventoryList).not.toContain("purchase_price");
    expect(inventoryPage).not.toContain(
      "purchasePrice: Number(batch.purchase_price)",
    );
    // Summary expired value + detail purchase price stay owner-only.
    expect(inventoryPage).toContain('canPerformForOrg(membership.organization_id, role, "cost.view")');
    expect(inventoryDetail).toContain("canViewCost");
  });

  it("new dictionary keys exist in both languages", () => {
    for (const key of [
      "batchesCount:",
      "searchBatchesPlaceholder:",
      "batchDetails:",
      "stockOnHand:",
    ]) {
      expect(dictionary.split(key).length - 1, key).toBeGreaterThanOrEqual(2);
    }
  });
});
