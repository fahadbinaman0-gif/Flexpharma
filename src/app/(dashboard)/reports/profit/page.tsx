import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { ReportFilterForm } from "@/components/reports/report-filter-form";
import { getExpensesByCategory, getProfit } from "@/lib/server/reports";
import { listBranches } from "@/lib/server/inventory";
import { parseReportParams } from "@/lib/server/report-filters";
import { formatBDT } from "@/lib/money";
import { formatDateBD } from "@/lib/dates";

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

  const rows: { label: string; value: number; strong?: boolean }[] = [
    { label: "Gross sales", value: profit.gross_sales },
    { label: "Discounts given", value: -profit.discounts },
    { label: "Net sales", value: profit.net_sales, strong: true },
    { label: "Cost of goods sold (COGS)", value: -profit.cogs },
    { label: "Gross profit", value: profit.gross_profit, strong: true },
    { label: "Expenses", value: -profit.expenses },
    { label: "Net profit", value: profit.net_profit, strong: true },
  ];

  return (
    <div>
      <PageHeader
        title="Profit"
        description={`From ${formatDateBD(from)} to ${formatDateBD(to)}. Owner only — profit figures are sensitive.`}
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
            COGS is the purchase price of the batches actually sold. Net
            profit is gross profit minus the expenses recorded in this
            period.
          </p>
        </CardContent>
      </Card>
      <Card>
        <CardContent className="pt-6">
          <p className="mb-3 text-sm font-medium">Expenses by category</p>
          {byCategory.length === 0 ? (
            <p className="text-sm leading-relaxed text-muted-foreground">
              No expenses in this period.
            </p>
          ) : (
            <ul className="space-y-2 text-sm">
              {byCategory.map((row) => (
                <li key={row.category} className="flex justify-between">
                  <span className="capitalize">{row.category}</span>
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
