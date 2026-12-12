import { describe, expect, it } from "vitest";
import {
  buildRestockItems,
  computeDailySellRate,
  groupRestockItems,
  restockDraftCost,
  restockLineCost,
  suggestRestockQuantity,
  COVER_DAYS,
  FALLBACK_TARGET_MULTIPLIER,
  HISTORY_DAYS,
  type RestockBatchInput,
} from "@/lib/restock";
import { parseRestockDraftItems } from "@/lib/validation/purchases";
import type { MedicineRow } from "@/lib/supabase/database.types";

function medicine(
  overrides: Partial<MedicineRow> & { id: string },
): MedicineRow {
  return {
    organization_id: "org-1",
    brand_name: "Napa",
    generic_name: "Paracetamol",
    strength: "500mg",
    dosage_form: "Tablet",
    manufacturer: "Beximco",
    barcode: null,
    pack_size: null,
    unit: null,
    min_stock: 10,
    data_source: "manual",
    last_verified_at: null,
    is_active: true,
    created_at: "2026-12-01T00:00:00Z",
    updated_at: "2026-12-01T00:00:00Z",
    ...overrides,
  };
}

function batch(
  overrides: Partial<RestockBatchInput> & {
    id: string;
    medicine_id: string;
  },
): RestockBatchInput {
  return {
    expiry_date: "2027-12-31",
    purchase_price: 1,
    selling_price: 1.2,
    quantity_on_hand: 5,
    created_at: "2026-12-01T00:00:00Z",
    ...overrides,
  };
}

describe("restock sell rate", () => {
  it("divides units sold by the 30-day window", () => {
    expect(HISTORY_DAYS).toBe(30);
    expect(computeDailySellRate(60)).toBe(2);
    expect(computeDailySellRate(0)).toBe(0);
    expect(computeDailySellRate(45)).toBe(1.5);
  });

  it("covers 14 days of sales minus on-hand, never below zero", () => {
    expect(COVER_DAYS).toBe(14);
    // 60 sold in 30 days = 2/day -> 14 days = 28, on hand 5 -> 23.
    expect(
      suggestRestockQuantity({ onHand: 5, minStock: 10, unitsSold: 60 }),
    ).toEqual({ suggestedQty: 23, dailyRate: 2, basis: "sales" });
    // On hand already covers 14 days -> 0, not negative.
    expect(
      suggestRestockQuantity({ onHand: 40, minStock: 10, unitsSold: 60 }),
    ).toEqual({ suggestedQty: 0, dailyRate: 2, basis: "sales" });
    // Fractional daily rate rounds the cover up: 1/day -> 14, on hand 1 -> 13.
    expect(
      suggestRestockQuantity({ onHand: 1, minStock: 10, unitsSold: 30 }),
    ).toEqual({ suggestedQty: 13, dailyRate: 1, basis: "sales" });
    // 7 sold in 30 days -> 0.2333/day -> ceil(3.27) = 4 cover, on hand 0 -> 4.
    const slow = suggestRestockQuantity({
      onHand: 0,
      minStock: 10,
      unitsSold: 7,
    });
    expect(slow.basis).toBe("sales");
    expect(slow.suggestedQty).toBe(4);
  });

  it("falls back to twice the minimum stock with no sales history", () => {
    expect(FALLBACK_TARGET_MULTIPLIER).toBe(2);
    expect(
      suggestRestockQuantity({ onHand: 4, minStock: 10, unitsSold: 0 }),
    ).toEqual({ suggestedQty: 16, dailyRate: 0, basis: "no-history" });
    // Out of stock with min 10 -> target 20.
    expect(
      suggestRestockQuantity({ onHand: 0, minStock: 10, unitsSold: 0 }),
    ).toEqual({ suggestedQty: 20, dailyRate: 0, basis: "no-history" });
    // Already at twice the minimum -> 0.
    expect(
      suggestRestockQuantity({ onHand: 20, minStock: 10, unitsSold: 0 }),
    ).toEqual({ suggestedQty: 0, dailyRate: 0, basis: "no-history" });
  });
});

describe("restock draft cost", () => {
  it("rounds line totals to two decimals and sums the draft", () => {
    expect(restockLineCost(3, 0.33)).toBe(0.99);
    expect(restockLineCost(10, 1.255)).toBe(12.55);
    expect(restockLineCost(0, 5)).toBe(0);
    expect(
      restockDraftCost([
        { quantity: 10, purchasePrice: 1.2 },
        { quantity: 5, purchasePrice: 2 },
      ]),
    ).toBe(22);
  });
});

describe("buildRestockItems", () => {
  const meds = [
    medicine({ id: "med-low", brand_name: "Napa" }),
    medicine({ id: "med-ok", brand_name: "Seclo", min_stock: 5 }),
    medicine({ id: "med-never", brand_name: "Orsaline" }),
    medicine({ id: "med-expired", brand_name: "Fimoxyl" }),
  ];
  const batches = [
    batch({ id: "b-low", medicine_id: "med-low", quantity_on_hand: 5 }),
    batch({ id: "b-ok", medicine_id: "med-ok", quantity_on_hand: 6 }),
    // Expired batch: its units are dead stock, so the medicine is out of stock.
    batch({
      id: "b-expired",
      medicine_id: "med-expired",
      quantity_on_hand: 50,
      expiry_date: "2026-11-01",
    }),
  ];
  const base = {
    medicines: meds,
    batches,
    unitsSoldByMedicine: new Map([["med-low", 60]]),
    lastSupplierByMedicine: new Map([["med-low", "sup-1"]]),
    catalogPriceByMedicine: new Map<string, number>(),
    today: "2026-12-11",
  };

  it("lists only low-stock medicines that have been stocked before", () => {
    const items = buildRestockItems(base);
    expect(items.map((i) => i.medicineId).sort()).toEqual([
      "med-expired",
      "med-low",
    ]);
    const low = items.find((i) => i.medicineId === "med-low");
    expect(low?.onHand).toBe(5);
    expect(low?.suggestedQty).toBe(23);
    expect(low?.basis).toBe("sales");
    expect(low?.lastSupplierId).toBe("sup-1");
    const expired = items.find((i) => i.medicineId === "med-expired");
    expect(expired?.onHand).toBe(0);
    expect(expired?.basis).toBe("no-history");
    expect(expired?.suggestedQty).toBe(20);
  });

  it("uses the latest batch price, then the catalog price, then none", () => {
    const withCatalog = buildRestockItems({
      ...base,
      batches: [
        batch({
          id: "b-low-zero",
          medicine_id: "med-low",
          quantity_on_hand: 5,
          purchase_price: 0,
          selling_price: 0,
          created_at: "2026-12-10T00:00:00Z",
        }),
      ],
      catalogPriceByMedicine: new Map([["med-low", 0.8]]),
    });
    const low = withCatalog.find((i) => i.medicineId === "med-low");
    expect(low?.purchasePrice).toBe(0.8);
    expect(low?.priceSource).toBe("catalog");
    expect(low?.sellingPrice).toBe(0.8);

    const noPrice = buildRestockItems({
      ...base,
      batches: [
        batch({
          id: "b-low-zero",
          medicine_id: "med-low",
          quantity_on_hand: 5,
          purchase_price: 0,
          selling_price: 0,
          created_at: "2026-12-10T00:00:00Z",
        }),
      ],
    });
    const lowNone = noPrice.find((i) => i.medicineId === "med-low");
    expect(lowNone?.purchasePrice).toBe(0);
    expect(lowNone?.priceSource).toBe("none");
  });

  it("sums unexpired batches and uses the newest batch for the price", () => {
    const items = buildRestockItems({
      ...base,
      batches: [
        batch({
          id: "b-old",
          medicine_id: "med-low",
          quantity_on_hand: 3,
          purchase_price: 1,
          selling_price: 1.2,
          created_at: "2026-12-01T00:00:00Z",
        }),
        batch({
          id: "b-new",
          medicine_id: "med-low",
          quantity_on_hand: 2,
          purchase_price: 1.5,
          selling_price: 1.8,
          created_at: "2026-12-09T00:00:00Z",
        }),
      ],
    });
    const low = items.find((i) => i.medicineId === "med-low");
    expect(low?.onHand).toBe(5);
    expect(low?.purchasePrice).toBe(1.5);
    expect(low?.priceSource).toBe("batch");
    expect(low?.sellingPrice).toBe(1.8);
  });
});

describe("groupRestockItems", () => {
  it("groups by last supplier, unassigned last, names sorted", () => {
    const items = [
      { medicineId: "a", lastSupplierId: "sup-b" },
      { medicineId: "b", lastSupplierId: null },
      { medicineId: "c", lastSupplierId: "sup-a" },
    ].map((partial) => ({
      ...partial,
      brandName: partial.medicineId,
      genericName: null,
      strength: null,
      dosageForm: null,
      onHand: 0,
      minStock: 10,
      unitsSold: 0,
      dailyRate: 0,
      suggestedQty: 20,
      basis: "no-history" as const,
      purchasePrice: 1,
      priceSource: "batch" as const,
      sellingPrice: 1.2,
    }));
    const groups = groupRestockItems(
      items,
      new Map([
        ["sup-a", "Alpha Pharma"],
        ["sup-b", "Beta Traders"],
      ]),
    );
    expect(groups.map((g) => g.supplierId)).toEqual([
      "sup-a",
      "sup-b",
      null,
    ]);
    expect(groups[0].supplierName).toBe("Alpha Pharma");
    expect(groups[2].items.map((i) => i.medicineId)).toEqual(["b"]);
  });
});

describe("parseRestockDraftItems", () => {
  const good = {
    medicineId: "11111111-1111-4111-8111-111111111111",
    quantity: 10,
    purchasePrice: 1.2,
    sellingPrice: 1.5,
  };

  it("parses valid draft lines and drops anything invalid", () => {
    expect(parseRestockDraftItems(JSON.stringify([good]))).toEqual([
      { ...good },
    ]);
    expect(parseRestockDraftItems(JSON.stringify([good, { ...good, quantity: 0 }]))).toEqual([
      { ...good },
    ]);
    expect(parseRestockDraftItems(JSON.stringify([good, { ...good, medicineId: "nope" }]))).toEqual([
      { ...good },
    ]);
  });

  it("returns an empty list for missing, broken or non-array input", () => {
    expect(parseRestockDraftItems(null)).toEqual([]);
    expect(parseRestockDraftItems(undefined)).toEqual([]);
    expect(parseRestockDraftItems("not json")).toEqual([]);
    expect(parseRestockDraftItems(JSON.stringify({ medicineId: "x" }))).toEqual(
      [],
    );
  });
});
