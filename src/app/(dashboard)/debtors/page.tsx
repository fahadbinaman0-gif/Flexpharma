import { connection } from "next/server";
import { PageHeader } from "@/components/layout/page-header";
import { BackLink } from "@/components/layout/back-link";
import { DebtorsView } from "@/components/customers/debtors-view";
import { listDebtors } from "@/lib/server/debtors";
import { filterDebtors } from "@/lib/debtors";
import { getServerDictionary, getServerLocale } from "@/lib/i18n/server";

/**
 * Debtors (baki list) — every customer who still owes money,
 * biggest due first, with the total outstanding on top.
 *
 * The balance is the customer_balances RPC's number (sum of
 * sale_due over completed sales), never typed in. Deactivated
 * customers with a balance stay on the list, marked — the money
 * is still owed. The oldest-baki age is derived from the oldest
 * sale that still has a due (same formula as sale_due); when it
 * cannot be derived the line is omitted, never guessed.
 *
 * Access follows the Customers module: the dashboard layout
 * refuses direct visits when the Owner switched it off for the
 * role, and listDebtors re-checks customers.manage server-side.
 * The WhatsApp button only appears for a valid Bangladeshi
 * mobile and opens a prefilled reminder — nothing auto-sends.
 */
export default async function DebtorsPage({
  searchParams,
}: {
  searchParams?: Promise<{ q?: string }>;
}) {
  await connection();
  const params = (await searchParams) ?? {};
  const q = (params.q ?? "").trim();
  const t = await getServerDictionary();
  const locale = await getServerLocale();
  const d = t.debtors;
  const { debtors, totalPaisa, pharmacyName } = await listDebtors();
  const visible = filterDebtors(debtors, q);

  return (
    <div>
      <PageHeader
        title={d.title}
        description={d.description}
        actions={
          <BackLink
            href="/customers"
            label={t.customers.backToCustomers}
            className="mb-0"
          />
        }
      />
      <DebtorsView
        debtors={debtors}
        visible={visible}
        totalPaisa={totalPaisa}
        pharmacyName={pharmacyName}
        q={q}
        labels={d}
        dueLabel={t.customers.due}
        searchLabel={t.common.search}
        locale={locale}
      />
    </div>
  );
}
