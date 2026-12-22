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
        <CardContent className="p-3.5 sm:p-4">
          <dl className="space-y-2 text-sm">
            {rows.map((row) => (
              <div
                key={row.label}
                className={`flex min-w-0 items-baseline justify-between gap-3 border-b pb-2 last:border-0 last:pb-0 ${
                  row.strong ? "font-semibold" : ""
                }`}
              >
                <dt className="min-w-0 break-words">{row.label}</dt>
                <dd className="shrink-0 tabular-nums">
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
        <CardContent className="p-3.5 sm:p-4">
          <p className="mb-2 text-[15px] font-semibold">
            {t.reports.expensesByCategory}
          </p>
          {byCategory.length === 0 ? (
            <p className="text-sm leading-relaxed text-muted-foreground">
              {t.reports.noExpensesPeriod}
            </p>
          ) : (
            <ul className="divide-y text-sm">
              {byCategory.map((row) => (
                <li
                  key={row.category}
                  className="flex min-w-0 items-baseline justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                >
                  <span className="min-w-0 break-words">
                    {
                      t.expenses.categories[
                        row.category as keyof typeof t.expenses.categories
                      ]
                    }
                  </span>
                  <span className="shrink-0 tabular-nums">
                    {formatBDT(row.total)}{" "}
                    <span className="text-muted-foreground">
                      ({row.expense_count})
                    </span>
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
