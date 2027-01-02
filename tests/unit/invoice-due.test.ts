import { describe, expect, it } from "vitest";
import { hasInvoiceDue, saleDueAmount } from "@/lib/invoice-due";

/**
 * Invoice Due row (owner, 2026-12-31): due customers' invoices show
 * what is still owed, with the same definition as sale detail
 * (sale_due: total − returns − net payments).
 */
describe("invoice due", () => {
  it("is total minus payments for a plain due sale", () => {
    expect(saleDueAmount(1301.5, 0, 500)).toBe(801.5);
    expect(hasInvoiceDue(801.5)).toBe(true);
  });

  it("full-due sale owes the whole total", () => {
    expect(saleDueAmount(1301.5, 0, 0)).toBe(1301.5);
  });

  it("fully paid sale has no due row", () => {
    expect(saleDueAmount(1301.5, 0, 1301.5)).toBe(0);
    expect(hasInvoiceDue(0)).toBe(false);
  });

  it("a return offsetting due lowers it without cash moving", () => {
    // ৳900 sale, ৳200 paid, ৳450 return → due ৳250, not ৳700.
    expect(saleDueAmount(900, 450, 200)).toBe(250);
  });

  it("rounds float noise to paisa", () => {
    expect(saleDueAmount(7832.75, 0, 7832.75)).toBe(0);
    expect(hasInvoiceDue(0.001)).toBe(false);
  });
});
