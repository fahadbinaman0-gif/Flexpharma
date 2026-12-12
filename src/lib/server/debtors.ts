import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/lib/server/membership";
import { todayDhakaISO } from "@/lib/dates";
import {
  buildDebtors,
  oldestUnpaidByCustomer,
  toPaisa,
  type Debtor,
  type DebtorPayment,
  type DebtorReturn,
  type DebtorSale,
} from "@/lib/debtors";

/**
 * Debtors (baki list) read — server only.
 *
 * Permission: customers.manage, enforced here via requirePermission
 * (the Owner's module switch is the authority for Manager/Staff;
 * the Owner always has it). The dashboard layout also refuses
 * direct visits to /debtors when the module is off, but this check
 * is the server-side backstop, not just a hidden link.
 *
 * Balance source: the customer_balances RPC (migration 0025) —
 * sum of sale_due over completed sales. No stored balance column
 * exists and none is invented. The RPC covers every customer of
 * the pharmacy including deactivated ones, and so does this list:
 * deactivating a customer does not cancel money they still owe.
 *
 * Oldest-baki age: derived from the debtor customers' completed
 * sales plus their payments and returns, using the same formula
 * as sale_due (see src/lib/debtors.ts). No migration needed.
 * Everything is scoped to the caller's own organization, resolved
 * from their authenticated membership; RLS enforces the same.
 */

export type DebtorList = {
  debtors: Debtor[];
  /** Sum of every debtor's balance, integer paisa. */
  totalPaisa: number;
  pharmacyName: string;
};

/** PostgREST .in() lists ride in the URL — keep each chunk modest. */
const IN_CHUNK = 200;

function chunks<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    out.push(items.slice(i, i + size));
  }
  return out;
}

export async function listDebtors(): Promise<DebtorList> {
  const ctx = await requirePermission("customers.manage");
  const organizationId = ctx.organization.id;
  const supabase = await createClient();

  const [customersResult, balancesResult] = await Promise.all([
    supabase
      .from("customers")
      .select("id, name, phone, is_active")
      .eq("organization_id", organizationId),
    supabase.rpc("customer_balances", {
      p_organization_id: organizationId,
    }),
  ]);

  const balances: Record<string, number> = {};
  for (const row of balancesResult.data ?? []) {
    balances[row.customer_id] = row.outstanding;
  }
  const customers = (customersResult.data ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    phone: row.phone,
    isActive: row.is_active,
  }));

  // Only customers who actually owe need their sales loaded for
  // the oldest-baki derivation.
  const debtorIds = customers
    .filter((customer) => toPaisa(balances[customer.id]) > 0)
    .map((customer) => customer.id);

  let sales: DebtorSale[] = [];
  if (debtorIds.length > 0) {
    const saleRows = [];
    for (const ids of chunks(debtorIds, IN_CHUNK)) {
      const { data } = await supabase
        .from("sales")
        .select("id, customer_id, status, total, created_at")
        .eq("organization_id", organizationId)
        .eq("status", "completed")
        .in("customer_id", ids);
      saleRows.push(...(data ?? []));
    }
    sales = saleRows.map((row) => ({
      id: row.id,
      customerId: row.customer_id,
      status: row.status,
      total: row.total,
      createdAt: row.created_at,
    }));
  }

  const payments: DebtorPayment[] = [];
  const returns: DebtorReturn[] = [];
  const saleIds = sales.map((sale) => sale.id);
  for (const ids of chunks(saleIds, IN_CHUNK)) {
    const [paymentsResult, returnsResult] = await Promise.all([
      supabase
        .from("payments")
        .select("reference_id, direction, amount")
        .eq("organization_id", organizationId)
        .eq("reference_type", "sale")
        .in("reference_id", ids),
      supabase
        .from("sale_returns")
        .select("sale_id, refund_amount")
        .eq("organization_id", organizationId)
        .in("sale_id", ids),
    ]);
    for (const row of paymentsResult.data ?? []) {
      payments.push({
        saleId: row.reference_id,
        direction: row.direction,
        amount: row.amount,
      });
    }
    for (const row of returnsResult.data ?? []) {
      returns.push({ saleId: row.sale_id, refundAmount: row.refund_amount });
    }
  }

  const { debtors, totalPaisa } = buildDebtors({
    customers,
    balances,
    oldestUnpaid: oldestUnpaidByCustomer(sales, payments, returns),
    todayISO: todayDhakaISO(),
  });

  return { debtors, totalPaisa, pharmacyName: ctx.organization.name ?? "" };
}
