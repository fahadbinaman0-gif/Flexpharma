import { Card, CardContent } from "@/components/ui/card";
import { BackLink } from "@/components/layout/back-link";
import { PageHeader } from "@/components/layout/page-header";
import { ReportFilterForm } from "@/components/reports/report-filter-form";
import { getExpensesByCategory, getProfit } from "@/lib/server/reports";
import { listBranches } from "@/lib/server/inventory";
import { parseReportParams } from "@/lib/server/report-filters";
import { formatBDT } from "@/lib/money";
import { formatDateBD } from "@/lib/dates";
import { getServerDictionary } from "@/lib/i18n/server";

/**
 * Profit report (Phase 6) — owner only.
 * Net sales minus cost of goods sold is gross profit; gross profit
 * minus expenses is net profit. Sales revenue is never called
 * profit anywhere on this page.
 */
export default async function ProfitReportPage({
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
  const [profit, byCategory] = await Promise.all([
    getProfit(branchId, from, to),
    getExpensesByCategory(branchId, from, to),
  ]);
  const t = await getServerDictionary();

  const rows: { label: string; value: number; strong?: boolean }[] = [
    { label: t.reports.grossSales, value: profit.gross_sales },
    { label: t.reports.discountsGiven, value: -profit.discounts },
    { label: t.reports.returnsLabel, value: -profit.returns },
    { label: t.reports.netSales, value: profit.net_sales, strong: true },
    { label: t.reports.cogs, value: -profit.cogs },
    { label: t.reports.grossProfit, value: profit.gross_profit, strong: true },
    { label: t.reports.expensesLabel, value: -profit.expenses },
    { label: t.reports.netProfit, value: profit.net_profit, strong: true },
  ];

  return (
    <div>
      <BackLink href="/reports" label={t.reports.backToReports} />
      <PageHeader
        title={t.reports.links.profit.title}
        description={t.reports.profitDesc
          .replace("{from}", formatDateBD(from))
          .replace("{to}", formatDateBD(to))}
      />
      <ReportFilterForm
        action="/reports/profit"
        from={from}
        to={to}
        branchId={branchId}
        branches={branches}
      />
      <Card className="mb-4">
        <CardContent className="pt-6">
          <dl className="space-y-2 text-sm">
            {rows.map((row) => (
              <div
                key={row.label}
                className={`flex justify-between border-b pb-2 last:border-0 last:pb-0 ${
                  row.strong ? "font-semibold" : ""
                }`}
              >
                <dt>{row.label}</dt>
                <dd>
                  {row.value < 0 ? "− " : ""}
                  {formatBDT(Math.abs(row.value))}
                </dd>
              </div>
            ))}
          </dl>
          <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
            {t.reports.cogsNote}
          </p>
        </CardContent>
      </Card>
      <Card>
        <CardContent className="pt-6">
          <p className="mb-3 text-sm font-medium">
            {t.reports.expensesByCategory}
          </p>
          {byCategory.length === 0 ? (
            <p className="text-sm leading-relaxed text-muted-foreground">
              {t.reports.noExpensesPeriod}
            </p>
          ) : (
            <ul className="space-y-2 text-sm">
              {byCategory.map((row) => (
                <li key={row.category} className="flex justify-between">
                  <span>
                    {
                      t.expenses.categories[
                        row.category as keyof typeof t.expenses.categories
                      ]
                    }
                  </span>
                  <span>
                    {formatBDT(row.total)} ({row.expense_count})
                  </span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
