/**
 * Purchase receive check — compare the sum of the received line items
 * against the total printed on the supplier's invoice.
 *
 * Money is compared in whole paisa (integer cents) so a floating
 * point wobble can never turn a matching invoice into a warning.
 * Each line is rounded to whole paisa first, exactly like the
 * database: the `create_purchase_draft` RPC stores every
 * `line_total` as NUMERIC(12,2), so the check sums the same rounded
 * lines the purchase total is built from.
 *
 * TOLERANCE: a difference of ৳1.00 or less is NOT a mismatch.
 * Suppliers round invoice totals to the nearest taka, so a few
 * paisa either way is normal. Anything more than ৳1.00 is flagged —
 * the owner may still save (discount, rounding, transport charge),
 * but only after seeing the difference and confirming it.
 */

export const INVOICE_TOTAL_TOLERANCE_PAISA = 100; // ৳1.00

export type InvoiceLineInput = {
  quantity: number;
  purchasePrice: number;
};

/** Whole paisa for an amount: Math.round, never a float comparison. */
export function toPaisa(amount: number): number {
  return Math.round(amount * 100);
}

/**
 * Sum of the line totals in whole paisa. Each line is rounded to
 * paisa first (quantity × purchase price), matching the RPC's
 * per-line NUMERIC(12,2) rounding. Empty lines add up to 0.
 */
export function purchaseLinesTotalPaisa(
  items: InvoiceLineInput[],
): number {
  let total = 0;
  for (const item of items) {
    const quantity = Number.isFinite(item.quantity) ? item.quantity : 0;
    const price = Number.isFinite(item.purchasePrice)
      ? item.purchasePrice
      : 0;
    total += toPaisa(quantity * price);
  }
  return total;
}

export type InvoiceTotalComparison = {
  /** Sum of the received lines, in whole paisa. */
  linesTotalPaisa: number;
  /** The total printed on the supplier's invoice, in whole paisa — null when none was entered. */
  invoiceTotalPaisa: number | null;
  /**
   * Invoice minus lines, in whole paisa — null when no invoice total
   * was entered. Positive means the invoice is higher than the lines
   * (e.g. a transport charge); negative means the lines add up to
   * more than the invoice (e.g. a discount).
   */
  differencePaisa: number | null;
  /** True only when an invoice total was entered and it differs from the lines by more than ৳1.00. */
  mismatch: boolean;
};

/**
 * Compare the received lines against the entered invoice total.
 * No invoice total (null / undefined / not a finite number) means
 * nothing to compare — never a mismatch.
 */
export function compareInvoiceTotal(
  linesTotalPaisa: number,
  invoiceTotal: number | null | undefined,
): InvoiceTotalComparison {
  const invoiceTotalPaisa =
    typeof invoiceTotal === "number" && Number.isFinite(invoiceTotal)
      ? toPaisa(invoiceTotal)
      : null;
  if (invoiceTotalPaisa === null) {
    return {
      linesTotalPaisa,
      invoiceTotalPaisa: null,
      differencePaisa: null,
      mismatch: false,
    };
  }
  const differencePaisa = invoiceTotalPaisa - linesTotalPaisa;
  return {
    linesTotalPaisa,
    invoiceTotalPaisa,
    differencePaisa,
    mismatch: Math.abs(differencePaisa) > INVOICE_TOTAL_TOLERANCE_PAISA,
  };
}
