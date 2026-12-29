/**
 * Shift float + cash variance (POS, migrations 0042 + 0055).
 *
 * Pure maths, no database: the same formulae the close_shift() RPC
 * applies in SQL, so the counter preview and the stored figures
 * agree. Money is rounded to the paisa (2 decimals) after every
 * step — JavaScript floats must never leak a 0.1 + 0.2 = 0.3000…4
 * into a variance.
 *
 * Variance formula (0055, payments ledger):
 *   expected cash = opening float + cash in − cash out
 *                   − cash expenses
 *   variance      = counted cash − expected cash
 * Positive variance = over (more cash in the drawer than expected),
 * negative = short, zero = exact.
 *
 * Cash in/out come from the payments ledger: rows the shift opener
 * recorded on this branch inside the window (opened_at →
 * closed_at) with method = cash. That covers cash sales, due
 * collections, refunds and purchase payments in the method they
 * were actually paid — a mixed-method sale only moves the drawer
 * by its cash part. Cash expenses (expenses.payment_method =
 * 'cash', recorded by the opener in the window) leave the drawer
 * too. The shift stays per-person: another cashier's drawer money
 * is never mixed in.
 *
 * The older cash-sales helpers below remain for history displays
 * of shifts closed before 0055.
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

/** One payments-ledger row the shift window needs. */
export type ShiftPaymentLike = {
  branch_id: string;
  created_by: string | null;
  direction: string;
  method: string;
  amount: number;
  created_at: string;
};

/** One expense row the shift window needs. */
export type ShiftExpenseLike = {
  branch_id: string;
  created_by: string | null;
  payment_method: string | null;
  amount: number;
  created_at: string;
};

export type ShiftCashLedger = {
  /** Cash payments in (sales, due collections) in the window. */
  cashIn: number;
  cashInCount: number;
  /** Cash payments out (refunds, purchase payments) in the window. */
  cashOut: number;
  cashOutCount: number;
  /** Cash expenses recorded by the opener in the window. */
  cashExpenses: number;
};

/**
 * Sum the drawer's ledger for a shift: the opener's cash payments
 * and cash expenses on this branch inside the window. Non-cash
 * methods never enter the drawer and are ignored.
 */
export function cashLedgerInShift(
  payments: ShiftPaymentLike[],
  expenses: ShiftExpenseLike[],
  shift: ShiftWindow,
): ShiftCashLedger {
  let cashIn = 0;
  let cashInCount = 0;
  let cashOut = 0;
  let cashOutCount = 0;
  for (const payment of payments) {
    if (payment.branch_id !== shift.branch_id) continue;
    if (payment.created_by !== shift.opened_by) continue;
    if (payment.method !== "cash") continue;
    if (!isSaleInShiftWindow(payment, shift)) continue;
    const amount = Number(payment.amount) || 0;
    if (payment.direction === "in") {
      cashIn += amount;
      cashInCount += 1;
    } else if (payment.direction === "out") {
      cashOut += amount;
      cashOutCount += 1;
    }
  }
  let cashExpenses = 0;
  for (const expense of expenses) {
    if (expense.branch_id !== shift.branch_id) continue;
    if (expense.created_by !== shift.opened_by) continue;
    if ((expense.payment_method ?? "cash") !== "cash") continue;
    if (!isSaleInShiftWindow(expense, shift)) continue;
    cashExpenses += Number(expense.amount) || 0;
  }
  return {
    cashIn: roundBDT(cashIn),
    cashInCount,
    cashOut: roundBDT(cashOut),
    cashOutCount,
    cashExpenses: roundBDT(cashExpenses),
  };
}

/** Expected drawer cash from the ledger (0055 formula). */
export function computeExpectedCashFromLedger(
  openingFloat: number,
  ledger: Pick<ShiftCashLedger, "cashIn" | "cashOut" | "cashExpenses">,
): number {
  return roundBDT(
    openingFloat + ledger.cashIn - ledger.cashOut - ledger.cashExpenses,
  );
}
