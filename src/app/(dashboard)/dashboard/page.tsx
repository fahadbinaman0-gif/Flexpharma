import { connection } from "next/server";
import Link from "next/link";
import {
  AlertTriangle,
  ShoppingBag,
  ShoppingCart,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { KpiCard } from "@/components/dashboard/kpi-card";
import { PaymentOverview } from "@/components/dashboard/payment-overview";
import { SalesChart } from "@/components/dashboard/sales-chart";
import { StockDonut } from "@/components/dashboard/stock-donut";
import {
  fillSalesByDay,
  monthRanges,
  previousDay,
  trendPercent,
} from "@/lib/dashboard";
import { medicineDisplayName } from "@/lib/search";
import { formatBDT } from "@/lib/money";
import { formatDateBD, formatDateTimeBD, todayDhakaISO } from "@/lib/dates";
import { getServerDictionary } from "@/lib/i18n/server";
import { getCurrentRole } from "@/lib/server/membership";
import { canPerform } from "@/lib/server/permissions";
import { listSales, listTodaySales } from "@/lib/server/sales";
import { getReturnsTotalForSaleIds } from "@/lib/server/returns";
import {
  getExpensesSummary,
  getExpiry,
  getPaymentSummary,
  getPurchasesSummary,
  getSalesByDay,
  getSalesSummary,
  getStockSummary,
  getTopSelling,
  type ExpiryRow,
} from "@/lib/server/reports";
import type { SaleRow } from "@/lib/supabase/database.types";
import { cn } from "@/lib/utils";

/**
 * Dashboard — the pharmacy's day at a glance, rebuilt on the
 * reference-dashboard pattern: KPI cards with trends, a sales chart,
 * a stock donut, top sellers, expiry alerts, a payment overview and
 * a business summary strip.
 *
 * Owner/Manager see the full dashboard. Staff see today's sales and
 * recent sales only — stock value, expiry and low-stock detail stay
 * with the roles that manage inventory. When the pharmacy has no
 * data yet, every figure is honestly 0 and the page points at the
 * first step (add a medicine / open the POS).
 */
export default async function DashboardPage() {
  // todayDhakaISO() reads the clock before any dynamic data access,
  // so mark this page dynamic first (same pattern as the reports hub).
  await connection();
  const t = await getServerDictionary();

  const today = todayDhakaISO();
  const { monthStart, prevStart, prevEnd } = monthRanges(today);
  const yesterday = previousDay(today);
  const role = await getCurrentRole();
  const canViewReports = canPerform(role, "reports.view");

  let todayNet = 0;
  let todayCount = 0;
  let todayTrend: number | null = null;
  let monthNet = 0;
  let monthTrend: number | null = null;
  let monthGrossProfit = 0;
  let monthCount = 0;
  let purchasesTotal = 0;
  let purchasesCount = 0;
  let purchasesTrend: number | null = null;
  let expensesTotal = 0;
  let chartPoints: { date: string; label: string; net: number }[] = [];
  let topSelling: Awaited<ReturnType<typeof getTopSelling>> = [];
  let stockSummary: Awaited<ReturnType<typeof getStockSummary>> | null = null;
  let paymentSummary: Awaited<ReturnType<typeof getPaymentSummary>> | null =
    null;
  let expiryAlerts: ExpiryRow[] = [];
  let recent: SaleRow[] = [];

  if (canViewReports) {
    const [
      todaySummary,
      yesterdaySummary,
      monthSummary,
      lastMonthSummary,
      purchasesMonth,
      purchasesLastMonth,
      expensesMonth,
      salesByDay,
      top,
      stock,
      payment,
      expiring,
      expired,
      sales,
    ] = await Promise.all([
      getSalesSummary(null, today, today),
      getSalesSummary(null, yesterday, yesterday),
      getSalesSummary(null, monthStart, today),
      getSalesSummary(null, prevStart, prevEnd),
      getPurchasesSummary(null, monthStart, today),
      getPurchasesSummary(null, prevStart, prevEnd),
      getExpensesSummary(null, monthStart, today),
      getSalesByDay(null, monthStart, today),
      getTopSelling(null, monthStart, today, 5),
      getStockSummary(null),
      getPaymentSummary(null, monthStart, today),
      getExpiry(null, "30"),
      getExpiry(null, "expired"),
      listSales(),
    ]);
    todayNet = todaySummary.net_sales;
    todayCount = todaySummary.sale_count;
    todayTrend = trendPercent(todaySummary.net_sales, yesterdaySummary.net_sales);
    monthNet = monthSummary.net_sales;
    monthTrend = trendPercent(monthSummary.net_sales, lastMonthSummary.net_sales);
    monthGrossProfit = monthSummary.gross_profit;
    monthCount = monthSummary.sale_count;
    purchasesTotal = purchasesMonth.total;
    purchasesCount = purchasesMonth.purchase_count;
    purchasesTrend = trendPercent(
      purchasesMonth.total,
      purchasesLastMonth.total,
    );
    expensesTotal = expensesMonth.total;
    chartPoints = fillSalesByDay(salesByDay, monthStart, today);
    topSelling = top;
    stockSummary = stock;
    paymentSummary = payment;
    expiryAlerts = [...expiring, ...expired]
      .sort((a, b) => a.expiry_date.localeCompare(b.expiry_date))
      .slice(0, 5);
    recent = sales.slice(0, 5);
  } else {
    const [todayRows, sales] = await Promise.all([
      listTodaySales(),
      listSales(),
    ]);
    const monthRows = sales.filter(
      (row) =>
        row.status === "completed" &&
        row.created_at >= `${monthStart}T00:00:00+06:00`,
    );
    // Staff have no reports permission, so the summary RPC is not
    // available here — net today's and this month's sales of item
    // returns the same way the report does (sale-date basis).
    const [todayReturns, monthReturns] = await Promise.all([
      getReturnsTotalForSaleIds(todayRows.map((row) => row.id)),
      getReturnsTotalForSaleIds(monthRows.map((row) => row.id)),
    ]);
    todayNet =
      todayRows.reduce((sum, row) => sum + row.total, 0) - todayReturns;
    todayCount = todayRows.length;
    monthNet =
      monthRows.reduce((sum, row) => sum + row.total, 0) - monthReturns;
    recent = sales.slice(0, 5);
  }

  const hasData = todayCount > 0 || recent.length > 0;
  const lowStockCount = stockSummary
    ? stockSummary.low_stock +
      stockSummary.out_of_stock +
      stockSummary.expired
    : 0;
  const margin =
    monthNet > 0 ? (monthGrossProfit / monthNet) * 100 : null;
  const netProfit = monthGrossProfit - expensesTotal;
  const maxTopRevenue = topSelling[0]?.revenue ?? 0;

  return (
    <div>
      <PageHeader
        title={t.nav.dashboard}
        description={t.dashboard.todayAt.replace(
          "{date}",
          formatDateBD(today),
        )}
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <KpiCard
          icon={ShoppingCart}
          label={t.dashboard.salesToday}
          value={formatBDT(todayNet)}
          trend={todayTrend}
          trendLabel={t.dashboard.vsYesterday}
          subtext={
            todayCount === 0
              ? t.dashboard.noSalesToday
              : `${todayCount} ${todayCount === 1 ? t.dashboard.sale : t.dashboard.sales}`
          }
        />
        <KpiCard
          icon={TrendingUp}
          label={t.dashboard.salesThisMonth}
          value={formatBDT(monthNet)}
          trend={monthTrend}
          trendLabel={t.dashboard.vsLastMonth}
          subtext={t.dashboard.monthTo
            .replace("{from}", formatDateBD(monthStart))
            .replace("{to}", formatDateBD(today))}
        />
        {canViewReports && (
          <>
            <KpiCard
              icon={ShoppingBag}
              label={t.dashboard.purchasesThisMonth}
              value={formatBDT(purchasesTotal)}
              trend={purchasesTrend}
              trendLabel={t.dashboard.vsLastMonth}
              subtext={t.dashboard.purchasesCount.replace(
                "{n}",
                String(purchasesCount),
              )}
            />
            <KpiCard
              icon={Wallet}
              label={t.dashboard.profitThisMonth}
              value={formatBDT(monthGrossProfit)}
              trend={null}
              subtext={
                margin === null
                  ? t.dashboard.monthTo
                      .replace("{from}", formatDateBD(monthStart))
                      .replace("{to}", formatDateBD(today))
                  : t.dashboard.marginPct.replace(
                      "{n}",
                      margin.toFixed(1),
                    )
              }
            />
            <KpiCard
              icon={AlertTriangle}
              label={t.dashboard.lowStockItems}
              value={String(lowStockCount)}
              trend={null}
              danger={lowStockCount > 0}
              href="/inventory?status=attention"
              subtext={
                stockSummary
                  ? t.dashboard.lowStockSub
                      .replace("{out}", String(stockSummary.out_of_stock))
                      .replace("{exp}", String(stockSummary.expired))
                  : t.dashboard.noBatches
              }
            />
          </>
        )}
      </div>

      {canViewReports && stockSummary && paymentSummary && (
        <>
          <div className="mt-6 grid gap-6 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle>{t.dashboard.salesChart}</CardTitle>
                <CardDescription>{t.dashboard.salesChartDesc}</CardDescription>
              </CardHeader>
              <CardContent>
                <SalesChart data={chartPoints} netLabel={t.sales.total} />
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>{t.dashboard.stockSummary}</CardTitle>
                <CardDescription>
                  {t.dashboard.totalBatches.replace(
                    "{n}",
                    String(stockSummary.total_batches),
                  )}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <StockDonut
                  summary={stockSummary}
                  labels={{
                    in_stock: t.dashboard.inStock,
                    low_stock: t.dashboard.lowStock,
                    out_of_stock: t.dashboard.outOfStock,
                    expired: t.dashboard.expired,
                  }}
                  totalLabel={t.dashboard.totalBatches.replace(
                    "{n}",
                    String(stockSummary.total_batches),
                  )}
                />
              </CardContent>
            </Card>
          </div>

          <div className="mt-6 grid gap-6 lg:grid-cols-3">
            <Card>
              <CardHeader>
                <CardTitle>{t.dashboard.topSelling}</CardTitle>
                <CardDescription>{t.dashboard.topSellingDesc}</CardDescription>
              </CardHeader>
              <CardContent>
                {topSelling.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    {t.dashboard.noTopSelling}
                  </p>
                ) : (
                  <ul className="space-y-4">
                    {topSelling.map((row, index) => (
                      <li key={row.medicine_id}>
                        <div className="flex items-baseline gap-2 text-sm">
                          <span className="w-4 shrink-0 font-medium text-muted-foreground">
                            {index + 1}
                          </span>
                          <span className="flex-1 font-medium">
                            {medicineDisplayName(row.brand_name, row.strength)}
                          </span>
                          <span className="font-medium">
                            {formatBDT(row.revenue)}
                          </span>
                        </div>
                        <div className="mt-1.5 flex items-center gap-2 pl-6">
                          <span
                            className="h-1.5 rounded-full bg-brand-500"
                            style={{
                              width: `${
                                maxTopRevenue === 0
                                  ? 0
                                  : (row.revenue / maxTopRevenue) * 100
                              }%`,
                            }}
                          />
                          <span className="text-xs text-muted-foreground">
                            {t.dashboard.unitsSold.replace(
                              "{n}",
                              String(row.units_sold),
                            )}
                          </span>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>{t.dashboard.expiryAlerts}</CardTitle>
                <CardDescription>
                  {t.dashboard.expiryAlertsDesc}
                </CardDescription>
              </CardHeader>
              <CardContent>
                {expiryAlerts.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    {t.dashboard.noExpiryAlerts}
                  </p>
                ) : (
                  <ul className="divide-y">
                    {expiryAlerts.map((row) => {
                      const daysLeft = Math.round(
                        (Date.parse(row.expiry_date) - Date.parse(today)) /
                          86400000,
                      );
                      return (
                        <li
                          key={row.batch_id}
                          className="flex items-center gap-3 py-3 text-sm"
                        >
                          <AlertTriangle
                            className={cn(
                              "size-4 shrink-0",
                              daysLeft < 0
                                ? "text-red-600 dark:text-red-400"
                                : "text-amber-600 dark:text-amber-400",
                            )}
                          />
                          <span className="flex-1 font-medium">
                            {medicineDisplayName(row.brand_name, row.strength)}
                            <span className="block text-xs font-normal text-muted-foreground">
                              {t.dashboard.batch} {row.batch_no} ·{" "}
                              {formatDateBD(row.expiry_date)}
                            </span>
                          </span>
                          <span
                            className={cn(
                              "rounded-full px-2 py-0.5 text-xs font-medium",
                              daysLeft < 0
                                ? "bg-red-50 text-red-600 dark:bg-red-950/60 dark:text-red-400"
                                : "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-400",
                            )}
                          >
                            {daysLeft < 0
                              ? t.dashboard.expiredDaysAgo.replace(
                                  "{n}",
                                  String(-daysLeft),
                                )
                              : t.dashboard.daysLeft.replace(
                                  "{n}",
                                  String(daysLeft),
                                )}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>{t.dashboard.paymentOverview}</CardTitle>
                <CardDescription>
                  {t.dashboard.monthTo
                    .replace("{from}", formatDateBD(monthStart))
                    .replace("{to}", formatDateBD(today))}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <PaymentOverview
                  summary={paymentSummary}
                  labels={{
                    received: t.dashboard.received,
                    paidOut: t.dashboard.paidOut,
                    outstanding: t.dashboard.outstanding,
                  }}
                />
              </CardContent>
            </Card>
          </div>

          <Card className="mt-6">
            <CardHeader>
              <CardTitle>{t.dashboard.businessSummary}</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
                {[
                  { label: t.dashboard.revenue, value: formatBDT(monthNet) },
                  {
                    label: t.reports.expensesLabel,
                    value: formatBDT(expensesTotal),
                  },
                  {
                    label: t.dashboard.grossProfit,
                    value: formatBDT(monthGrossProfit),
                  },
                  {
                    label: t.dashboard.netProfit,
                    value: formatBDT(netProfit),
                    danger: netProfit < 0,
                  },
                  {
                    label: t.dashboard.transactions,
                    value: String(monthCount + purchasesCount),
                  },
                ].map((item) => (
                  <div key={item.label}>
                    <dt className="text-sm text-muted-foreground">
                      {item.label}
                    </dt>
                    <dd
                      className={cn(
                        "mt-1 text-lg font-bold",
                        item.danger && "text-red-600 dark:text-red-400",
                      )}
                    >
                      {item.value}
                    </dd>
                  </div>
                ))}
              </dl>
            </CardContent>
          </Card>
        </>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>{t.dashboard.recentSales}</CardTitle>
            <CardDescription>
              {recent.length === 0
                ? t.dashboard.noSalesYet
                : t.dashboard.latestSales}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {recent.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {t.dashboard.openPosFirst}
              </p>
            ) : (
              <ul className="divide-y">
                {recent.map((sale) => (
                  <li key={sale.id}>
                    <Link
                      href={`/sales/${sale.id}`}
                      className="flex items-center gap-3 py-3 text-sm hover:text-brand-700"
                    >
                      <span className="font-medium">{sale.invoice_no}</span>
                      <span className="flex-1 text-muted-foreground">
                        {formatDateTimeBD(sale.created_at)}
                      </span>
                      <span className="text-muted-foreground">
                        {sale.status === "returned"
                          ? t.dashboard.returned
                          : t.purchases[
                              sale.payment_method as
                                | "cash"
                                | "bkash"
                                | "nagad"
                                | "card"
                                | "other"
                            ]}
                      </span>
                      <span className="font-medium">
                        {formatBDT(sale.total)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        {!canViewReports && (
          <Card>
            <CardHeader>
              <CardTitle>{t.dashboard.startSelling}</CardTitle>
              <CardDescription>{t.dashboard.startSellingDesc}</CardDescription>
            </CardHeader>
            <CardContent>
              <Button asChild>
                <Link href="/pos">{t.dashboard.openPos}</Link>
              </Button>
            </CardContent>
          </Card>
        )}
      </div>

      {!hasData && (
        <p className="mt-6 text-sm text-muted-foreground">
          {t.dashboard.setupStart}{" "}
          <Link href="/medicines/new" className="font-medium text-brand-700">
            {t.nav.medicines}
          </Link>{" "}
          {t.dashboard.setupEnd}
        </p>
      )}
    </div>
  );
}
