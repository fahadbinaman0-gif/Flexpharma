import { Card, CardContent } from "@/components/ui/card";
import { BackLink } from "@/components/layout/back-link";
import { PageHeader } from "@/components/layout/page-header";
import { ReportFilterForm } from "@/components/reports/report-filter-form";
import { getSalesByDay, getSalesSummary } from "@/lib/server/reports";
import { listBranches } from "@/lib/server/inventory";
import { parseReportParams } from "@/lib/server/report-filters";
import { formatBDT } from "@/lib/money";
import { formatDateBD } from "@/lib/dates";
import { getServerDictionary } from "@/lib/i18n/server";

/**
 * Sales report (Phase 6). Daily and monthly sales for a date
 * range: gross sales, discounts, net sales and sale count.
 * Returned sales are excluded — they are not sales any more.
 */
export default async function SalesReportPage({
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
  const [summary, byDay] = await Promise.all([
    getSalesSummary(branchId, from, to),
    getSalesByDay(branchId, from, to),
  ]);
  const t = await getServerDictionary();

  return (
    <div>
      <BackLink href="/reports" label={t.reports.backToReports} />
      <PageHeader
        title={t.reports.links.sales.title}
        description={t.reports.salesDesc
          .replace("{from}", formatDateBD(from))
          .replace("{to}", formatDateBD(to))}
      />
      <ReportFilterForm
        action="/reports/sales"
        from={from}
        to={to}
        branchId={branchId}
        branches={branches}
      />
      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Card>
          <CardContent className="pt-6">
            <p className="text-sm text-muted-foreground">
              {t.reports.grossSales}
            </p>
            <p className="mt-1 text-2xl font-semibold">
              {formatBDT(summary.gross_sales)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <p className="text-sm text-muted-foreground">
              {t.reports.discountsLabel}
            </p>
            <p className="mt-1 text-2xl font-semibold">
              {formatBDT(summary.discounts)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <p className="text-sm text-muted-foreground">
              {t.reports.returnsLabel}
            </p>
            <p className="mt-1 text-2xl font-semibold">
              {formatBDT(summary.returns)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <p className="text-sm text-muted-foreground">
              {t.reports.netSales}
            </p>
            <p className="mt-1 text-2xl font-semibold">
              {formatBDT(summary.net_sales)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <p className="text-sm text-muted-foreground">
              {t.reports.salesCount}
            </p>
            <p className="mt-1 text-2xl font-semibold">
              {summary.sale_count}
            </p>
          </CardContent>
        </Card>
      </div>
      {byDay.length === 0 ? (
        <Card>
          <CardContent className="pt-6 text-sm leading-relaxed text-muted-foreground">
            {t.reports.noSalesPeriod}
          </CardContent>
        </Card>
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="px-4 py-3 font-medium">{t.reports.day}</th>
                  <th className="px-4 py-3 text-right font-medium">
                    {t.reports.gross}
                  </th>
                  <th className="px-4 py-3 text-right font-medium">
                    {t.reports.discountsLabel}
                  </th>
                  <th className="px-4 py-3 text-right font-medium">
                    {t.reports.returnsLabel}
                  </th>
                  <th className="px-4 py-3 text-right font-medium">
                    {t.reports.netSales}
                  </th>
                  <th className="px-4 py-3 text-right font-medium">
                    {t.reports.salesCount}
                  </th>
                </tr>
              </thead>
              <tbody>
                {byDay.map((row) => (
                  <tr key={row.day} className="border-b last:border-0">
                    <td className="px-4 py-3">{formatDateBD(row.day)}</td>
                    <td className="px-4 py-3 text-right">
                      {formatBDT(row.gross_sales)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {formatBDT(row.discounts)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {formatBDT(row.returns)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {formatBDT(row.net_sales)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {row.sale_count}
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
