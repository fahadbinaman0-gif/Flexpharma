import { describe, expect, it } from "vitest";
import {
  INVOICE_TOTAL_TOLERANCE_PAISA,
  compareInvoiceTotal,
  purchaseLinesTotalPaisa,
  toPaisa,
} from "@/lib/purchase-invoice-check";

describe("purchase receive check (invoice total vs lines)", () => {
  it("exposes the ৳1.00 tolerance as 100 paisa", () => {
    expect(INVOICE_TOTAL_TOLERANCE_PAISA).toBe(100);
  });

  it("sums line totals in whole paisa, rounding each line first", () => {
    expect(
      purchaseLinesTotalPaisa([
        { quantity: 10, purchasePrice: 1.2 },
        { quantity: 3, purchasePrice: 45.5 },
      ]),
    ).toBe(1200 + 13650);
    // 3 × 33.33 = 99.99 exactly in paisa; 7 × 0.1 is a classic
    // float trap (0.7000000000000001) and must still be 70 paisa.
    expect(
      purchaseLinesTotalPaisa([{ quantity: 3, purchasePrice: 33.33 }]),
    ).toBe(9999);
    expect(
      purchaseLinesTotalPaisa([{ quantity: 7, purchasePrice: 0.1 }]),
    ).toBe(70);
  });

  it("sums to zero for empty lines", () => {
    expect(purchaseLinesTotalPaisa([])).toBe(0);
    expect(compareInvoiceTotal(0, null).mismatch).toBe(false);
  });

  it("matches when the invoice total equals the lines exactly", () => {
    const comparison = compareInvoiceTotal(toPaisa(148.5), 148.5);
    expect(comparison.linesTotalPaisa).toBe(14850);
    expect(comparison.invoiceTotalPaisa).toBe(14850);
    expect(comparison.differencePaisa).toBe(0);
    expect(comparison.mismatch).toBe(false);
  });

  it("does not flag a difference within the ৳1.00 tolerance", () => {
    // Supplier rounded the invoice to the nearest taka: ৳1.00 over.
    expect(compareInvoiceTotal(toPaisa(100), 101).mismatch).toBe(false);
    expect(compareInvoiceTotal(toPaisa(100), 101).differencePaisa).toBe(100);
    // And ৳1.00 under.
    expect(compareInvoiceTotal(toPaisa(100), 99).mismatch).toBe(false);
    expect(compareInvoiceTotal(toPaisa(100), 99).differencePaisa).toBe(-100);
    // A few paisa either way is rounding, not a mismatch.
    expect(compareInvoiceTotal(toPaisa(100), 100.05).mismatch).toBe(false);
  });

  it("flags a difference above the ৳1.00 tolerance, either way", () => {
    // Invoice higher than the lines (e.g. a transport charge).
    const over = compareInvoiceTotal(toPaisa(100), 101.01);
    expect(over.mismatch).toBe(true);
    expect(over.differencePaisa).toBe(101);
    // Invoice lower than the lines (e.g. a discount).
    const under = compareInvoiceTotal(toPaisa(100), 90);
    expect(under.mismatch).toBe(true);
    expect(under.differencePaisa).toBe(-1000);
  });

  it("never flags when no invoice total was entered", () => {
    for (const missing of [null, undefined, Number.NaN]) {
      const comparison = compareInvoiceTotal(toPaisa(250.75), missing);
      expect(comparison.invoiceTotalPaisa).toBe(null);
      expect(comparison.differencePaisa).toBe(null);
      expect(comparison.mismatch).toBe(false);
    }
  });

  it("rounds the entered invoice total to whole paisa before comparing", () => {
    // 100.005 cannot be typed (the form allows 2 decimals), but a
    // stored value with a third decimal must not wobble the check.
    expect(compareInvoiceTotal(toPaisa(100), 100.004).mismatch).toBe(false);
    expect(compareInvoiceTotal(toPaisa(100), 100.004).differencePaisa).toBe(0);
  });
});
