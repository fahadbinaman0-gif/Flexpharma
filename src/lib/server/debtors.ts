import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/lib/server/membership";
import { todayDhakaISO } from "@/lib/dates";
import {
  fetchAllPages,
  fetchAllPagesInChunks,
} from "@/lib/server/fetch-all-pages";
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

export async function listDebtors(): Promise<DebtorList> {
  const ctx = await requirePermission("customers.manage");
  const organizationId = ctx.organization.id;
  const supabase = await createClient();

  // Paged + chunked (Area C4): customers, their sales, payments
  // and returns must never truncate at the 1000-row cap — a lost
  // tail understates who owes what. Errors propagate.
  const [customerRows, balancesResult] = await Promise.all([
    fetchAllPages<{
      id: string;
      name: string;
      phone: string | null;
      is_active: boolean;
    }>(
      (from, to) =>
        supabase
          .from("customers")
          .select("id, name, phone, is_active")
          .eq("organization_id", organizationId)
          .order("id", { ascending: true })
          .range(from, to) as PromiseLike<{
          data:
            | {
                id: string;
                name: string;
                phone: string | null;
                is_active: boolean;
              }[]
            | null;
          error: { message?: string; code?: string } | null;
        }>,
    ),
    supabase.rpc("customer_balances", {
      p_organization_id: organizationId,
    }),
  ]);
  if (balancesResult.error) {
    const thrown = new Error(
      balancesResult.error.message ?? "Could not load customer balances.",
    ) as Error & { code?: string };
    if (balancesResult.error.code) thrown.code = balancesResult.error.code;
    throw thrown;
  }

  const balances: Record<string, number> = {};
  for (const row of balancesResult.data ?? []) {
    balances[row.customer_id] = row.outstanding;
  }
  const customers = customerRows.map((row) => ({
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
    const saleRows = await fetchAllPagesInChunks<
      {
        id: string;
        customer_id: string;
        status: string;
        total: number;
        created_at: string;
      },
      string
    >(debtorIds, (chunk, from, to) =>
      supabase
        .from("sales")
        .select("id, customer_id, status, total, created_at")
        .eq("organization_id", organizationId)
        .eq("status", "completed")
        .in("customer_id", chunk)
        .order("id", { ascending: true })
        .range(from, to) as PromiseLike<{
        data:
          | {
              id: string;
              customer_id: string;
              status: string;
              total: number;
              created_at: string;
            }[]
          | null;
        error: { message?: string; code?: string } | null;
      }>,
    );
    sales = saleRows.map((row) => ({
      id: row.id,
      customerId: row.customer_id,
      status: row.status,
      total: row.total,
      createdAt: row.created_at,
    }));
  }

  const saleIds = sales.map((sale) => sale.id);
  const [paymentRows, returnRows] =
    saleIds.length === 0
      ? [[], []]
      : await Promise.all([
          fetchAllPagesInChunks<
            { reference_id: string; direction: "in" | "out"; amount: number },
            string
          >(saleIds, (chunk, from, to) =>
            supabase
              .from("payments")
              .select("id, reference_id, direction, amount")
              .eq("organization_id", organizationId)
              .eq("reference_type", "sale")
              .in("reference_id", chunk)
              .order("id", { ascending: true })
              .range(from, to) as PromiseLike<{
              data:
                | {
                    reference_id: string;
                    direction: "in" | "out";
                    amount: number;
                  }[]
                | null;
              error: { message?: string; code?: string } | null;
            }>,
          ),
          fetchAllPagesInChunks<
            { sale_id: string; refund_amount: number },
            string
          >(saleIds, (chunk, from, to) =>
            supabase
              .from("sale_returns")
              .select("id, sale_id, refund_amount")
              .eq("organization_id", organizationId)
              .in("sale_id", chunk)
              .order("id", { ascending: true })
              .range(from, to) as PromiseLike<{
              data: { sale_id: string; refund_amount: number }[] | null;
              error: { message?: string; code?: string } | null;
            }>,
          ),
        ]);
  const payments: DebtorPayment[] = paymentRows.map((row) => ({
    saleId: row.reference_id,
    direction: row.direction,
    amount: row.amount,
  }));
  const returns: DebtorReturn[] = returnRows.map((row) => ({
    saleId: row.sale_id,
    refundAmount: row.refund_amount,
  }));

  const { debtors, totalPaisa } = buildDebtors({
    customers,
    balances,
    oldestUnpaid: oldestUnpaidByCustomer(sales, payments, returns),
    todayISO: todayDhakaISO(),
  });

  return { debtors, totalPaisa, pharmacyName: ctx.organization.name ?? "" };
}
