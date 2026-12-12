import { DHAKA_TIME_ZONE } from "@/lib/dates";
import { daysBetweenISO } from "@/lib/prescriptions";
import { buildWhatsAppShareUrl, normalizeBdPhone } from "@/lib/whatsapp";

/**
 * Debtors (baki list) helpers — pure, unit-testable.
 *
 * The outstanding balance itself is never computed here from thin
 * air: it comes from the customer_balances RPC (migration 0025),
 * the sum of sale_due over a customer's completed sales. This
 * module only filters/sorts those balances and derives the
 * "oldest baki" age from the same per-sale due formula sale_due
 * uses:
 *
 *   due = total − returned value − net received
 *         (payments in minus payments out)
 *
 * Money is handled in integer paisa so filtering, sorting and the
 * total are exact — a balance of ৳0.004 of float dust is not a
 * debtor, and the total never drifts by a paisa.
 */

/** Taka (number or numeric string from PostgREST) → integer paisa. */
export function toPaisa(amount: number | string | null | undefined): number {
  const value = typeof amount === "string" ? Number(amount) : amount;
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return 0;
  }
  return Math.round(value * 100);
}

export type DebtorCustomer = {
  id: string;
  name: string;
  phone: string | null;
  isActive: boolean;
};

export type Debtor = DebtorCustomer & {
  /** Outstanding balance in integer paisa, always > 0. */
  amountPaisa: number;
  /** Dhaka calendar date (YYYY-MM-DD) of the oldest sale still owed
   * on, or null when it cannot be derived from the sales given. */
  oldestUnpaidDate: string | null;
  /** Whole Dhaka days from oldestUnpaidDate to today, or null. */
  oldestAgeDays: number | null;
};

export type DebtorSale = {
  id: string;
  customerId: string | null;
  status: string;
  total: number | string;
  /** Sale timestamp (ISO) as stored. */
  createdAt: string;
};

export type DebtorPayment = {
  saleId: string;
  direction: "in" | "out";
  amount: number | string;
};

export type DebtorReturn = {
  saleId: string;
  refundAmount: number | string;
};

/**
 * The due on one sale in paisa, mirroring the sale_due RPC
 * (migration 0025): total − refunds − net received. Callers pass
 * only that sale's payments and returns.
 */
export function saleDuePaisa(
  sale: Pick<DebtorSale, "total">,
  payments: DebtorPayment[],
  returns: DebtorReturn[],
): number {
  let due = toPaisa(sale.total);
  for (const ret of returns) due -= toPaisa(ret.refundAmount);
  for (const payment of payments) {
    due -= payment.direction === "in"
      ? toPaisa(payment.amount)
      : -toPaisa(payment.amount);
  }
  return due;
}

/** Dhaka calendar date (YYYY-MM-DD) of a stored timestamp. */
export function dhakaISODate(timestamp: string): string | null {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: DHAKA_TIME_ZONE,
  }).format(date);
}

/**
 * Oldest still-owed sale date per customer. Only completed sales
 * count — the same scope customer_balances uses — and only sales
 * whose derived due is above zero. A customer with a balance but
 * no derivable open sale (should not happen; data may be partial)
 * simply gets no entry, and the page omits the age rather than
 * inventing one.
 */
export function oldestUnpaidByCustomer(
  sales: DebtorSale[],
  payments: DebtorPayment[],
  returns: DebtorReturn[],
): Record<string, string> {
  const paymentsBySale = new Map<string, DebtorPayment[]>();
  for (const payment of payments) {
    const list = paymentsBySale.get(payment.saleId) ?? [];
    list.push(payment);
    paymentsBySale.set(payment.saleId, list);
  }
  const returnsBySale = new Map<string, DebtorReturn[]>();
  for (const ret of returns) {
    const list = returnsBySale.get(ret.saleId) ?? [];
    list.push(ret);
    returnsBySale.set(ret.saleId, list);
  }

  const oldest: Record<string, string> = {};
  for (const sale of sales) {
    if (!sale.customerId || sale.status !== "completed") continue;
    const due = saleDuePaisa(
      sale,
      paymentsBySale.get(sale.id) ?? [],
      returnsBySale.get(sale.id) ?? [],
    );
    if (due <= 0) continue;
    const date = dhakaISODate(sale.createdAt);
    if (!date) continue;
    const current = oldest[sale.customerId];
    if (!current || date < current) oldest[sale.customerId] = date;
  }
  return oldest;
}

/**
 * The debtors list: customers whose RPC balance is above zero,
 * biggest due first (name breaks ties so the order is stable).
 * Deactivated customers are included — the money is still owed —
 * and carry isActive=false so the page can mark them.
 */
export function buildDebtors(args: {
  customers: DebtorCustomer[];
  /** Outstanding taka per customer id, from customer_balances. */
  balances: Record<string, number | string>;
  oldestUnpaid: Record<string, string>;
  /** Today as YYYY-MM-DD in Asia/Dhaka. */
  todayISO: string;
}): { debtors: Debtor[]; totalPaisa: number } {
  const debtors: Debtor[] = [];
  let totalPaisa = 0;
  for (const customer of args.customers) {
    const amountPaisa = toPaisa(args.balances[customer.id]);
    if (amountPaisa <= 0) continue;
    totalPaisa += amountPaisa;
    const oldestUnpaidDate = args.oldestUnpaid[customer.id] ?? null;
    const age = oldestUnpaidDate
      ? daysBetweenISO(oldestUnpaidDate, args.todayISO)
      : null;
    debtors.push({
      ...customer,
      amountPaisa,
      oldestUnpaidDate,
      // A future-dated sale (clock skew) reads as "today", never negative.
      oldestAgeDays: age === null ? null : Math.max(0, age),
    });
  }
  debtors.sort(
    (a, b) =>
      b.amountPaisa - a.amountPaisa || a.name.localeCompare(b.name),
  );
  return { debtors, totalPaisa };
}

/** Name/phone filter for the list search box (already-loaded rows). */
export function filterDebtors(debtors: Debtor[], query: string): Debtor[] {
  const clean = query.trim().toLowerCase();
  if (!clean) return debtors;
  const digits = clean.replace(/\D/g, "");
  return debtors.filter((debtor) => {
    if (debtor.name.toLowerCase().includes(clean)) return true;
    if (!digits || !debtor.phone) return false;
    return debtor.phone.replace(/\D/g, "").includes(digits);
  });
}

/**
 * One-tap WhatsApp baki reminder. The template comes from the
 * dictionary (EN/BN by locale) with {customer}, {pharmacy} and
 * {amount} placeholders. Unlike the refill reminder there is no
 * share-picker fallback: without a valid Bangladeshi mobile the
 * button is hidden (null), so a reminder about money owed can
 * never be aimed at a stranger by accident. Nothing is sent
 * automatically — the shopkeeper taps and sends.
 */
export function buildDebtorWhatsAppUrl(args: {
  template: string;
  customerName: string;
  pharmacyName: string;
  /** Formatted amount, e.g. formatBDT output in the page locale. */
  amountText: string;
  customerPhone: string | null | undefined;
}): string | null {
  if (!normalizeBdPhone(args.customerPhone ?? null)) return null;
  const message = args.template
    .replaceAll("{customer}", args.customerName)
    .replaceAll("{pharmacy}", args.pharmacyName)
    .replaceAll("{amount}", args.amountText);
  return buildWhatsAppShareUrl(message, args.customerPhone ?? null);
}
