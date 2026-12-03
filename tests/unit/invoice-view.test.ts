import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * Static guard for the invoice (Phase 5), from the user's printed
 * receipt (INV-20261202-00021, 2026-12-02): the Qty and Amount
 * columns ran together as "6৳720.00" on the 80mm receipt, the
 * branch line repeated the pharmacy name when the branch carried
 * the old name, and a brand that already ends with its strength
 * printed the strength twice ("Thyrox 100 mcg 100 mcg"). This
 * does not prove the print looks right — that needs the live
 * check — it only proves the view shipped with the required pieces.
 */
const invoiceView = readFileSync(
  path.resolve(
    __dirname,
    "../../src/components/sales/invoice-view.tsx",
  ),
  "utf8",
);

describe("Invoice view", () => {
  it("keeps Qty and Amount apart with padding", () => {
    expect(invoiceView).toContain('className="py-2 pl-2 text-right"');
    expect(invoiceView).toContain('className="py-2 pl-3 text-right"');
  });

  it("does not print the branch name when it is the pharmacy name", () => {
    expect(invoiceView).toContain(
      "branchName && branchName !== pharmacyName",
    );
  });

  it("does not repeat the strength when the brand already ends with it", () => {
    expect(invoiceView).toContain(
      "!item.medicines.brand_name.endsWith(",
    );
  });

  it("shows drug license, proprietor and email on the invoice when set, and hides them when blank", () => {
    expect(invoiceView).toContain("t.sales.drugLicense");
    expect(invoiceView).toContain("t.sales.proprietor");
    expect(invoiceView).toContain("{drugLicense ? (");
    expect(invoiceView).toContain("{proprietorName ? (");
    expect(invoiceView).toContain("{pharmacyEmail ? (");
    expect(invoiceView).toContain("drugLicense?: string | null");
  });
});
