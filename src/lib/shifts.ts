/**
 * Shift float + cash variance (POS, migration 0042).
 *
 * Pure maths, no database: the same formulae the close_shift() RPC
 * applies in SQL, so the counter preview and the stored figures
 * agree. Money is rounded to the paisa (2 decimals) after every
 * step — JavaScript floats must never leak a 0.1 + 0.2 = 0.3000…4
 * into a variance.
 *
 * Variance formula:
 *   expected cash = opening float + cash sales in the shift window
 *   variance      = counted cash − expected cash
 * Positive variance = over (more cash in the drawer than expected),
 * negative = short, zero = exact.
 *
 * A sale belongs to a shift by time window (opened_at → closed_at),
 * branch, and seller (sold_by = opened_by). Only completed CASH
 * sales count — bKash / Nagad / card sales never enter the drawer.
 * A part-paid (baki) cash sale counts as its paid_amount, the cash
 * that actually went into the drawer. Returns and expenses are NOT
 * counted: the app has no shift-scoped refund/expense record, and
 * the POS says so next to the close form instead of pretending.
 */

export type ShiftWindow = {
  branch_id: string;
  opened_by: string | null;
  opened_at: string;
  /** Null while the shift is still open. */
  closed_at: string | null;
};

/** The fields of a sale the shift window needs. */
export type ShiftSaleLike = {
  branch_id: string;
  sold_by: string | null;
  status: string;
  payment_method: string;
  paid_amount: number;
  created_at: string;
};

/** Round a BDT amount to the paisa. */
export function roundBDT(amount: number): number {
  return Math.round((Number.isFinite(amount) ? amount : 0) * 100) / 100;
}

/**
 * Expected drawer cash at close: the float the shift opened with
 * plus the cash taken in the shift window.
 */
export function computeExpectedCash(
  openingFloat: number,
  cashSalesTotal: number,
): number {
  return roundBDT(openingFloat + cashSalesTotal);
}

/**
 * Over/short variance: counted cash minus expected cash.
 * Positive = over, negative = short, 0 = exact.
 */
export function computeVariance(
  countedCash: number,
  expectedCash: number,
): number {
  return roundBDT(countedCash - expectedCash);
}

/** Cash taken in: completed sales paid in cash only. */
export function sumCashSales(
  sales: Pick<ShiftSaleLike, "status" | "payment_method" | "paid_amount">[],
): number {
  let total = 0;
  for (const sale of sales) {
    if (sale.status !== "completed") continue;
    if (sale.payment_method !== "cash") continue;
    total += Number(sale.paid_amount) || 0;
  }
  return roundBDT(total);
}

/**
 * Is this sale inside the shift's window? From opened_at up to (but
 * not including) closed_at — a sale rung up at the exact closing
 * second belongs to the next shift. An open shift has no upper bound.
 */
export function isSaleInShiftWindow(
  sale: Pick<ShiftSaleLike, "created_at">,
  shift: Pick<ShiftWindow, "opened_at" | "closed_at">,
): boolean {
  if (sale.created_at < shift.opened_at) return false;
  if (shift.closed_at !== null && sale.created_at >= shift.closed_at) {
    return false;
  }
  return true;
}

/**
 * The cash sales that belong to a shift: same branch, sold by the
 * opener, inside the window, completed, paid in cash. Returns the
 * count and the drawer total (sum of paid_amount).
 */
export function cashSalesInShift(
  sales: ShiftSaleLike[],
  shift: ShiftWindow,
): { count: number; total: number } {
  let count = 0;
  let total = 0;
  for (const sale of sales) {
    if (sale.branch_id !== shift.branch_id) continue;
    if (sale.sold_by !== shift.opened_by) continue;
    if (!isSaleInShiftWindow(sale, shift)) continue;
    if (sale.status !== "completed") continue;
    if (sale.payment_method !== "cash") continue;
    count += 1;
    total += Number(sale.paid_amount) || 0;
  }
  return { count, total: roundBDT(total) };
}
