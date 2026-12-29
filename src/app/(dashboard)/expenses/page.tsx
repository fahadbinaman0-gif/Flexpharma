import Link from "next/link";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { ReportFilterForm } from "@/components/reports/report-filter-form";
import { listExpenses } from "@/lib/server/expenses";
import { listBranches } from "@/lib/server/inventory";
import {
  getActiveMembershipForUser,
  getCurrentRole,
} from "@/lib/server/membership";
import { canPerformForOrg } from "@/lib/server/module-access";
import { parseReportParams } from "@/lib/server/report-filters";
import { formatBDT } from "@/lib/money";
import { formatDateBD } from "@/lib/dates";
import { getServerDictionary } from "@/lib/i18n/server";

/**
 * Expenses list (Phase 6). Business expenses for a date range,
 * newest first. Expenses are append-only — there is no edit or
 * delete; a wrong entry is corrected by a new entry.
 *
 * Phone: compact rows (category + date/branch/note left, amount
 * right) and the two stat cards side by side. Desktop keeps the
 * table.
 */
export default async function ExpensesPage({
  searchParams,
}: {
  searchParams?: Promise<{ from?: string; to?: string; branchId?: string }>;
}) {
  const params = (await searchParams) ?? {};
  const branches = await listBranches();
  const { from, to, branchId } = parseReportParams(
    params,
    branches.map((b) => b.id),
  );
  const expenses = await listExpenses(branchId, from, to);
  const branchName = (id: string) =>
    branches.find((b) => b.id === id)?.name ?? "—";
  const total = expenses.reduce((sum, e) => sum + Number(e.amount), 0);
  const [role, membership] = await Promise.all([
    getCurrentRole(),
    getActiveMembershipForUser(),
  ]);
  const canManage = membership
    ? await canPerformForOrg(membership.organization_id, role, "expenses.manage")
    : false;
  const t = await getServerDictionary();

  return (
    <div>
      <PageHeader
        title={t.pages.expenses.title}
        description={t.pages.expenses.description}
        actions={
          canManage ? (
            <Button asChild>
              <Link href="/expenses/new">
                <Plus className="size-4" aria-hidden="true" /> {t.expenses.addExpense}
              </Link>
            </Button>
          ) : undefined
        }
      />

      <ReportFilterForm
        action="/expenses"
        from={from}
        to={to}
        branchId={branchId}
        branches={branches}
      />

      <div className="mb-4 grid grid-cols-2 gap-3">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">
              {t.expenses.totalLabel}
              <span className="mt-0.5 block">
                {formatDateBD(from)} – {formatDateBD(to)}
              </span>
            </p>
            <p className="mt-1 truncate text-xl font-semibold tabular-nums sm:text-2xl">
              {formatBDT(total)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">{t.expenses.entries}</p>
            <p className="mt-1 text-xl font-semibold tabular-nums sm:text-2xl">
              {expenses.length}
            </p>
          </CardContent>
        </Card>
      </div>

      {expenses.length === 0 ? (
        <Card>
          <CardContent className="p-4 text-sm leading-relaxed text-muted-foreground">
            {t.expenses.noExpenses}
          </CardContent>
        </Card>
      ) : (
        <Card className="overflow-hidden">
          {/* Phone rows */}
          <div className="divide-y md:hidden">
            {expenses.map((expense) => (
              <div
                key={expense.id}
                className="flex min-w-0 items-center gap-3 px-3.5 py-3"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">
                    {t.expenses.categories[expense.category]}
                  </p>
                  <p className="mt-0.5 truncate text-xs text-muted-foreground">
                    {formatDateBD(expense.expense_date)} ·{" "}
                    {branchName(expense.branch_id)} ·{" "}
                    {
                      t.expenses.paymentMethods[
                        expense.payment_method ?? "cash"
                      ]
                    }
                    {expense.note ? ` · ${expense.note}` : ""}
                  </p>
                </div>
                <p className="shrink-0 text-sm font-semibold tabular-nums">
                  {formatBDT(Number(expense.amount))}
                </p>
              </div>
            ))}
          </div>

          {/* Desktop table */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th scope="col" className="px-4 py-3 font-medium">{t.expenses.date}</th>
                  <th scope="col" className="px-4 py-3 font-medium">{t.expenses.category}</th>
                  <th scope="col" className="px-4 py-3 font-medium">{t.expenses.branch}</th>
                  <th scope="col" className="px-4 py-3 font-medium">{t.expenses.noteHeader}</th>
                  <th scope="col" className="px-4 py-3 text-right font-medium">{t.expenses.amount}</th>
                </tr>
              </thead>
              <tbody>
                {expenses.map((expense) => (
                  <tr key={expense.id} className="border-b last:border-0">
                    <td className="px-4 py-3">
                      {formatDateBD(expense.expense_date)}
                    </td>
                    <td className="px-4 py-3">
                      {t.expenses.categories[expense.category]}
                      <span className="block text-xs text-muted-foreground">
                        {
                          t.expenses.paymentMethods[
                            expense.payment_method ?? "cash"
                          ]
                        }
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {branchName(expense.branch_id)}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {expense.note ?? "—"}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {formatBDT(Number(expense.amount))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
