import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { stripCostFromSellable, summarizeSellable } from "@/lib/server/sales";
import type { BatchWithMedicine } from "@/lib/server/inventory";
import type { MedicineRow } from "@/lib/supabase/database.types";
import {
  stripCostFromRestockPlan,
  type RestockSupplierGroup,
} from "@/lib/restock";
import { batchPricesUpdateSchema } from "@/lib/validation/inventory";

function src(relative: string): string {
  return readFileSync(path.resolve(__dirname, `../../${relative}`), "utf8");
}

function medicine(id: string, brand: string): MedicineRow {
  return {
    id,
    organization_id: "org-1",
    brand_name: brand,
    generic_name: null,
    strength: "500mg",
    dosage_form: "Tablet",
    manufacturer: null,
    barcode: null,
    pack_size: null,
    unit: null,
    data_source: "manual",
    last_verified_at: null,
    is_active: true,
    created_at: "2026-12-01T00:00:00Z",
    updated_at: "2026-12-01T00:00:00Z",
  } as unknown as MedicineRow;
}

function batch(
  id: string,
  medicineId: string,
  qty: number,
  purchasePrice: number,
  sellingPrice: number,
): BatchWithMedicine {
  return {
    id,
    organization_id: "org-1",
    branch_id: "branch-1",
    medicine_id: medicineId,
    batch_no: "B1",
    expiry_date: "2027-12-31",
    purchase_price: purchasePrice,
    selling_price: sellingPrice,
    quantity_on_hand: qty,
    created_at: "2026-12-01T00:00:00Z",
    updated_at: "2026-12-01T00:00:00Z",
    medicines: {
      brand_name: "",
      generic_name: null,
      strength: null,
      dosage_form: null,
    },
  } as unknown as BatchWithMedicine;
}

describe("cost visibility (Feature 8): POS payload stripping", () => {
  it("strips the FEFO purchase price but keeps price, stock and batch", () => {
    const sellable = summarizeSellable(
      [medicine("m1", "Napa")],
      [batch("b1", "m1", 10, 0.8, 1.2)],
      "2026-12-01",
    );
    expect(sellable[0].fefoBatch?.purchasePrice).toBe(0.8);
    const stripped = stripCostFromSellable(sellable);
    expect(stripped[0].fefoBatch?.purchasePrice).toBeNull();
    expect(stripped[0].unitPrice).toBe(1.2);
    expect(stripped[0].availableQty).toBe(10);
    expect(stripped[0].fefoBatch?.batchNo).toBe("B1");
    // The original list is untouched — stripping never mutates.
    expect(sellable[0].fefoBatch?.purchasePrice).toBe(0.8);
  });

  it("leaves a medicine with no FEFO batch alone", () => {
    const sellable = summarizeSellable([medicine("m1", "Napa")], [], "2026-12-01");
    expect(sellable).toEqual([]);
    expect(stripCostFromSellable([])).toEqual([]);
  });

  it("the POS loader hides cost by default — only an explicit opt-in keeps it", () => {
    const sales = src("src/lib/server/sales.ts");
    expect(sales).toContain("stripCostFromSellable");
    expect(sales).toContain("includeCost");
    // Default is stripped: the option must be explicitly true.
    expect(sales).toContain("options.includeCost === true ? sellable : stripCostFromSellable(sellable)");
  });

  it("the POS page only passes cost through for cost.view roles", () => {
    const page = src("src/app/(dashboard)/pos/page.tsx");
    expect(page).toContain('canPerform(role, "cost.view")');
    expect(page).toContain("includeCost: canViewCost");
    expect(page).toContain("branchId: selectedBranch?.id");
    expect(page).toContain("canViewCost={canViewCost}");
  });

  it("the POS screen asks the server for a boolean instead of reading cost itself", () => {
    const screen = src("src/components/sales/pos-screen.tsx");
    expect(screen).toContain("checkBelowCostAction");
    expect(screen).toContain("if (!canViewCost) return [];");
    expect(screen).toContain("serverBelowCostOpen");
    expect(screen).toContain("confirmServerBelowCostSale");
    // The server-checked panel shows no amounts: no per-line cost
    // or loss list inside it.
    const start = screen.indexOf("serverBelowCostOpen &&");
    expect(start).toBeGreaterThan(-1);
    const panel = screen.slice(start, start + 2000);
    expect(panel).not.toContain("belowCostLineDetail");
    expect(panel).not.toContain("belowCostTotalLoss");
  });

  it("the below-cost check action answers with a boolean only", () => {
    const actions = src("src/lib/server/sale-actions.ts");
    const start = actions.indexOf("export async function checkBelowCostAction");
    expect(start).toBeGreaterThan(-1);
    const fn = actions.slice(start, actions.indexOf("\n/**", start + 1));
    // The only value that leaves the server is the boolean.
    expect(fn).toContain("return { ok: true, belowCost: flagged.length > 0 }");
    expect(fn).not.toContain("loss");
    expect(fn).toContain("includeCost: true");
    expect(fn).toContain("check_below_cost");
  });
});

describe("cost visibility (Feature 8): restock planner stripping", () => {
  const groups: RestockSupplierGroup[] = [
    {
      supplierId: "s1",
      supplierName: "Supplier",
      items: [
        {
          medicineId: "m1",
          brandName: "Napa",
          genericName: "Paracetamol",
          strength: "500mg",
          dosageForm: "Tablet",
          onHand: 2,
          minStock: 10,
          unitsSold: 60,
          dailyRate: 2,
          suggestedQty: 23,
          basis: "sales",
          purchasePrice: 0.8,
          priceSource: "batch",
          sellingPrice: 1.2,
          lastSupplierId: "s1",
        },
      ],
    },
  ];

  it("zeroes the estimated cost and marks the price source as none", () => {
    const stripped = stripCostFromRestockPlan(groups);
    expect(stripped[0].items[0].purchasePrice).toBe(0);
    expect(stripped[0].items[0].priceSource).toBe("none");
    // Planning figures survive the strip.
    expect(stripped[0].items[0].suggestedQty).toBe(23);
    expect(stripped[0].items[0].onHand).toBe(2);
    expect(stripped[0].items[0].unitsSold).toBe(60);
    expect(groups[0].items[0].purchasePrice).toBe(0.8);
  });

  it("the planner hides every cost cell without the permission", () => {
    const planner = src("src/components/purchases/restock-planner.tsx");
    expect(planner).toContain("canViewCost");
    expect(planner).toContain("{canViewCost ? (");
    const page = src("src/app/(dashboard)/purchases/restock/page.tsx");
    expect(page).toContain("stripCostFromRestockPlan");
    expect(page).toContain("canViewCost={canViewCost}");
  });
});

describe("cost visibility (Feature 8): POS batch price editing", () => {
  const batchId = "33333333-3333-4333-8333-333333333333";

  it("the update schema accepts a missing purchase price (hidden cost)", () => {
    expect(
      batchPricesUpdateSchema.safeParse({
        batchId,
        sellingPrice: 120,
      }).success,
    ).toBe(true);
    expect(
      batchPricesUpdateSchema.safeParse({
        batchId,
        sellingPrice: 120,
        purchasePrice: 10,
      }).success,
    ).toBe(true);
    // The selling price rule is unchanged: 0 is still refused.
    expect(
      batchPricesUpdateSchema.safeParse({
        batchId,
        sellingPrice: 0,
      }).success,
    ).toBe(false);
  });

  it("the dialog hides the purchase input and never sends it without cost.view", () => {
    const dialog = src("src/components/sales/pos-medicine-edit-dialog.tsx");
    expect(dialog).toContain("canViewCost");
    expect(dialog).toContain("if (canViewCost) {");
    expect(dialog).toContain("row.purchasePrice ?? 0");
  });

  it("the server strips cost from the dialog payload and ignores a submitted cost without cost.view", () => {
    const actions = src("src/lib/server/inventory-actions.ts");
    expect(actions).toContain("purchasePrice: number | null");
    expect(actions).toContain("inventory_batches_masked");
    expect(actions).toContain("canViewCost && b.purchase_price !== null");
    expect(actions).toContain("canChangeCost");
    expect(actions).toContain("batchPricesUpdateSchema");
  });
});

describe("cost visibility (Feature 8): display surfaces gate on cost.view", () => {
  it("dashboard profit card, margin and profit summary rows are owner-only", () => {
    const page = src("src/app/(dashboard)/dashboard/page.tsx");
    expect(page).toContain('canPerformForOrg(membership.organization_id, role, "cost.view")');
    expect(page).toContain("{canViewCost ? (");
    expect(page).toContain("...(canViewCost");
  });

  it("inventory hides the expired value and the batch purchase price", () => {
    const list = src("src/app/(dashboard)/inventory/page.tsx");
    expect(list).toContain("canViewCost");
    expect(list).toContain("units.expired");
    const detail = src("src/app/(dashboard)/inventory/[id]/page.tsx");
    expect(detail).toContain("{canViewCost ? (");
    expect(detail).toContain("t.inventory.purchasePrice");
  });

  it("medicine detail hides the Purchase column", () => {
    const page = src("src/app/(dashboard)/medicines/[id]/page.tsx");
    expect(page).toContain("{canViewCost ? (");
  });

  it("purchase detail hides the per-line price and line total columns", () => {
    const page = src("src/app/(dashboard)/purchases/[id]/page.tsx");
    expect(page).toContain("{canViewCost ? (");
    // The return form no longer receives purchase prices at all.
    expect(page).toContain("quantity_returned: item.quantity_returned,");
    expect(page).not.toContain("items={items}");
  });

  it("purchase return refund preview is a server-computed aggregate", () => {
    const actions = src("src/lib/server/return-actions.ts");
    expect(actions).toContain("previewPurchaseRefundAction");
    expect(actions).toContain("refundTotal:");
    const form = src("src/components/returns/purchase-return-form.tsx");
    expect(form).toContain("previewPurchaseRefundAction");
    expect(form).toContain("PurchaseReturnLine");
    expect(form).not.toContain("purchase_price");
  });

  it("stock and expiry reports hide purchase-value figures", () => {
    const stock = src("src/app/(dashboard)/reports/stock/page.tsx");
    expect(stock).toContain("{canViewCost ? (");
    const expiry = src("src/app/(dashboard)/reports/expiry/page.tsx");
    expect(expiry).toContain("{canViewCost && totalAtRisk > 0");
    const hub = src("src/app/(dashboard)/reports/page.tsx");
    expect(hub).toContain("...(canViewCost");
  });

  it("sale history never computes a below-cost flag without cost.view", () => {
    const detail = src("src/app/(dashboard)/sales/[id]/page.tsx");
    expect(detail).toContain(
      "canViewCost ? getSaleBelowCostItems(sale) : Promise.resolve([])",
    );
    const list = src("src/app/(dashboard)/sales/page.tsx");
    expect(list).toContain("canViewCost");
    expect(list).toContain("new Set<string>()");
  });
});
