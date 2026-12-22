import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { summarizeMedicineStock } from "@/lib/medicine-stock-summary";

const list = readFileSync(
  path.resolve(
    __dirname,
    "../../src/components/medicines/medicine-live-search.tsx",
  ),
  "utf8",
);
const detail = readFileSync(
  path.resolve(
    __dirname,
    "../../src/app/(dashboard)/medicines/[id]/page.tsx",
  ),
  "utf8",
);

describe("Medicines professional (owner 2026-12-20)", () => {
  it("summary: sellable stock, FEFO price, nearest expiry, status", () => {
    const summaries = summarizeMedicineStock(
      [
        { id: "a", min_stock: 10 },
        { id: "b", min_stock: 10 },
        { id: "c", min_stock: 10 },
        { id: "d", min_stock: 10 },
      ],
      [
        { medicine_id: "a", expiry_date: "2028-08-01", selling_price: 15, quantity_on_hand: 40 },
        { medicine_id: "a", expiry_date: "2027-01-01", selling_price: 12, quantity_on_hand: 5 },
        { medicine_id: "b", expiry_date: "2028-01-01", selling_price: 5, quantity_on_hand: 3 },
        { medicine_id: "c", expiry_date: "2026-01-01", selling_price: 9, quantity_on_hand: 20 },
        { medicine_id: "d", expiry_date: "2027-01-10", selling_price: 9, quantity_on_hand: 50 },
      ],
      "2026-12-20",
    );
    expect(summaries.a).toMatchObject({
      stock: 45,
      unitPrice: 12,
      nearestExpiry: "2027-01-01",
      status: "expiring",
    });
    expect(summaries.b.status).toBe("low");
    expect(summaries.c).toMatchObject({
      stock: 0,
      expiredStock: 20,
      unitPrice: null,
      status: "expired",
    });
    expect(summaries.d.status).toBe("expiring");
  });

  it("list: summary filter chips + compact POS-shaped rows", () => {
    expect(list).toContain("t.inventory.allMedicines");
    expect(list).toContain("t.inventory.lowStock");
    expect(list).toContain("splitMedicineDisplayName");
    expect(list).toContain("shortCompanyName");
    expect(list).toContain("dosageFormIcon");
    expect(list).toContain("stripPrice(unitPrice, pieces)");
    expect(list).not.toContain("<table");
  });

  it("detail: summary stats + batch cards, cost stays owner-only", () => {
    expect(detail).toContain("summarizeMedicineStock");
    expect(detail).toContain("t.inventory.nearestExpiry");
    expect(detail).toContain("md:hidden");
    expect(detail).toContain("canViewCost");
    expect(detail).toContain("deactivateMedicineFormAction");
  });
});
