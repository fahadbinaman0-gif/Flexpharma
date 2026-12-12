import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { medicineMatchesQuery } from "@/lib/search";

/** The three fields a sale is found by: invoice no, customer name,
 * customer phone. Same matcher the Medicines page uses. */
const saleFields = (sale: {
  invoice_no: string;
  customer_name: string | null;
  customer_phone: string | null;
}) => [sale.invoice_no, sale.customer_name, sale.customer_phone];

const sale26 = {
  invoice_no: "INV-20261203-00026",
  customer_name: null,
  customer_phone: null,
};
const sale25 = {
  invoice_no: "INV-20261203-00025",
  customer_name: "Rahim Uddin",
  customer_phone: "01862685903",
};

describe("sales search", () => {
  it("finds a sale by invoice number, customer name, or phone", () => {
    expect(medicineMatchesQuery(saleFields(sale26), "00026")).toBe(true);
    expect(
      medicineMatchesQuery(saleFields(sale26), "INV-20261203-00026"),
    ).toBe(true);
    expect(medicineMatchesQuery(saleFields(sale25), "rahim")).toBe(true);
    expect(medicineMatchesQuery(saleFields(sale25), "01862")).toBe(true);
    expect(medicineMatchesQuery(saleFields(sale25), "Rahim 01862")).toBe(
      true,
    );
  });

  it("does not match other sales or unrelated words", () => {
    expect(medicineMatchesQuery(saleFields(sale26), "rahim")).toBe(false);
    expect(medicineMatchesQuery(saleFields(sale25), "00026")).toBe(false);
    expect(medicineMatchesQuery(saleFields(sale25), "karim")).toBe(false);
    expect(medicineMatchesQuery(saleFields(sale25), "")).toBe(true);
  });

  it("the sales page wires the live search over those three fields", () => {
    const page = readFileSync(
      path.resolve(__dirname, "../../src/app/(dashboard)/sales/page.tsx"),
      "utf8",
    );
    expect(page).toContain("SalesLiveSearch");
    expect(page).toContain("initialQuery");
    const component = readFileSync(
      path.resolve(
        __dirname,
        "../../src/components/sales/sales-live-search.tsx",
      ),
      "utf8",
    );
    expect(component).toContain("medicineMatchesQuery");
    expect(component).toContain("sale.invoice_no");
    expect(component).toContain("sale.customer_name");
    expect(component).toContain("sale.customer_phone");
    expect(component).toContain("t.sales.searchPlaceholder");
    expect(component).toContain("t.sales.noSearchResults");
  });
});

describe("below-cost flag in sales history", () => {
  it("the sales list badges below-cost sales, computed at read time", () => {
    // No new column or migration: the page asks for the flagged sale
    // ids and the list component badges them next to the status.
    const page = readFileSync(
      path.resolve(__dirname, "../../src/app/(dashboard)/sales/page.tsx"),
      "utf8",
    );
    expect(page).toContain("findBelowCostSaleIds(sales)");
    expect(page).toContain("belowCostSaleIds");
    const component = readFileSync(
      path.resolve(
        __dirname,
        "../../src/components/sales/sales-live-search.tsx",
      ),
      "utf8",
    );
    expect(component).toContain("belowCostSaleIds");
    expect(component).toContain("t.sales.belowCost");
  });

  it("the sale detail page flags the below-cost lines and their loss", () => {
    const page = readFileSync(
      path.resolve(
        __dirname,
        "../../src/app/(dashboard)/sales/[id]/page.tsx",
      ),
      "utf8",
    );
    expect(page).toContain("getSaleBelowCostItems(sale)");
    expect(page).toContain("t.sales.belowCostNote");
    expect(page).toContain("t.sales.belowCostDetail");
    expect(page).toContain("t.pos.belowCostTotalLoss");
  });
});
