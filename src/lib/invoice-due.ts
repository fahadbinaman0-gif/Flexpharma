/**
 * Invoice due amount (owner, 2026-12-31: due customers' invoices
 * should show the due). Matches the sale detail page, which uses
 * the sale_due() RPC: total − sale returns − net payments. That is
 * the CURRENT due, not a sale-time snapshot — paid_amount on the
 * sale grows with every due payment, and a return that offsets due
 * lowers it without cash changing hands, so total − paid_amount
 * alone would overstate the due after a return.
 */
export function saleDueAmount(
  total: number,
  returnsRefundTotal: number,
  netPaymentsTotal: number,
): number {
  const due = total - returnsRefundTotal - netPaymentsTotal;
  // Money is paisa-exact; round float noise away (1301.50 − 500).
  return Math.round(due * 100) / 100;
}

/** Show the Due row only when something is actually owed. */
export function hasInvoiceDue(due: number): boolean {
  return due > 0.005;
}
