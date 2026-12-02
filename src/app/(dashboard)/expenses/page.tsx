import Link from "next/link";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { ReportFilterForm } from "@/components/reports/report-filter-form";
import { listExpenses } from "@/lib/server/expenses";
import { listBranches } from "@/lib/server/inventory";
import { getCurrentRole } from "@/lib/server/membership";
import { canPerform } from "@/lib/server/permissions";
import { parseReportParams } from "@/lib/server/report-filters";
import { formatBDT } from "@/lib/money";
import { formatDateBD } from "@/lib/dates";
import { getServerDictionary } from "@/lib/i18n/server";

/**
 * Expenses list (Phase 6). Business expenses for a date range,
 * newest first. Expenses are append-only — there is no edit or
 * delete; a wrong entry is corrected by a new entry.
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
  const role = await getCurrentRole();
  const canManage = canPerform(role, "expenses.manage");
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

      <div className="mb-4 grid gap-3 sm:grid-cols-2">
        <Card>
          <CardContent className="pt-6">
            <p className="text-sm text-muted-foreground">
              {t.expenses.totalLabel} ({formatDateBD(from)} – {formatDateBD(to)})
            </p>
            <p className="mt-1 text-2xl font-semibold">{formatBDT(total)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <p className="text-sm text-muted-foreground">{t.expenses.entries}</p>
            <p className="mt-1 text-2xl font-semibold">{expenses.length}</p>
          </CardContent>
        </Card>
      </div>

      {expenses.length === 0 ? (
        <Card>
          <CardContent className="pt-6 text-sm leading-relaxed text-muted-foreground">
            {t.expenses.noExpenses}
          </CardContent>
        </Card>
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="px-4 py-3 font-medium">{t.expenses.date}</th>
                  <th className="px-4 py-3 font-medium">{t.expenses.category}</th>
                  <th className="px-4 py-3 font-medium">{t.expenses.branch}</th>
                  <th className="px-4 py-3 font-medium">{t.expenses.noteHeader}</th>
                  <th className="px-4 py-3 text-right font-medium">{t.expenses.amount}</th>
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
                    </td>
                    <td className="px-4 py-3">
                      {branchName(expense.branch_id)}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {expense.note ?? "—"}
                    </td>
                    <td className="px-4 py-3 text-right">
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
