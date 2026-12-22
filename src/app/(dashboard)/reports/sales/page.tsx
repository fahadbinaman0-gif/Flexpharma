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
      <div className="mb-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
        <Card>
          <CardContent className="p-3.5">
            <p className="truncate text-xs text-muted-foreground">
              {t.reports.grossSales}
            </p>
            <p className="mt-0.5 break-words text-xl font-bold tabular-nums sm:text-2xl">
              {formatBDT(summary.gross_sales)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3.5">
            <p className="truncate text-xs text-muted-foreground">
              {t.reports.discountsLabel}
            </p>
            <p className="mt-0.5 break-words text-xl font-bold tabular-nums sm:text-2xl">
              {formatBDT(summary.discounts)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3.5">
            <p className="truncate text-xs text-muted-foreground">
              {t.reports.returnsLabel}
            </p>
            <p className="mt-0.5 break-words text-xl font-bold tabular-nums sm:text-2xl">
              {formatBDT(summary.returns)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3.5">
            <p className="truncate text-xs text-muted-foreground">
              {t.reports.netSales}
            </p>
            <p className="mt-0.5 break-words text-xl font-bold tabular-nums sm:text-2xl">
              {formatBDT(summary.net_sales)}
            </p>
          </CardContent>
        </Card>
        <Card className="col-span-2 sm:col-span-1">
          <CardContent className="p-3.5">
            <p className="truncate text-xs text-muted-foreground">
              {t.reports.salesCount}
            </p>
            <p className="mt-0.5 break-words text-xl font-bold tabular-nums sm:text-2xl">
              {summary.sale_count}
            </p>
          </CardContent>
        </Card>
      </div>
      {byDay.length === 0 ? (
        <Card>
          <CardContent className="p-4 text-sm leading-relaxed text-muted-foreground">
            {t.reports.noSalesPeriod}
          </CardContent>
        </Card>
      ) : (
        <>
        <div className="flex flex-col gap-2.5 md:hidden">
          {byDay.map((row) => (
            <Card key={row.day} className="min-w-0">
              <CardContent className="p-3.5">
                <div className="flex min-w-0 items-start justify-between gap-3">
                  <span className="min-w-0">
                    <span className="block truncate text-[15px] font-semibold">
                      {formatDateBD(row.day)}
                    </span>
                    <span className="block text-[13px] text-muted-foreground">
                      {t.reports.salesCount}: {row.sale_count}
                    </span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block text-[11px] text-muted-foreground">
                      {t.reports.netSales}
                    </span>
                    <span className="block break-words text-[15px] font-bold tabular-nums">
                      {formatBDT(row.net_sales)}
                    </span>
                  </span>
                </div>
                <div className="mt-2.5 grid grid-cols-3 gap-2 border-t pt-2.5">
                  {(
                    [
                      [t.reports.gross, row.gross_sales],
                      [t.reports.discountsLabel, row.discounts],
                      [t.reports.returnsLabel, row.returns],
                    ] as const
                  ).map(([label, value]) => (
                    <span key={label} className="min-w-0">
                      <span className="block truncate text-[11px] text-muted-foreground">
                        {label}
                      </span>
                      <span className="block break-words text-[13px] font-medium tabular-nums">
                        {formatBDT(value)}
                      </span>
                    </span>
                  ))}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
        <Card className="hidden md:block">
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
        </>
      )}
    </div>
  );
}
