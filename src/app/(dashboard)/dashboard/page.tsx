import { connection } from "next/server";
import Link from "next/link";
import {
  AlertTriangle,
  ChevronRight,
  Crown,
  PackagePlus,
  Plus,
  ShoppingBag,
  ShoppingBasket,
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
import { OnboardingChecklist } from "@/components/dashboard/onboarding-checklist";
import { PaymentOverview } from "@/components/dashboard/payment-overview";
import { Revenue7DaysChart } from "@/components/dashboard/revenue-7-days-chart";
import { SalesChart } from "@/components/dashboard/sales-chart";
import { StockDonut } from "@/components/dashboard/stock-donut";
import { evaluateOnboardingChecklist } from "@/lib/onboarding";
import { shouldShowWelcome } from "@/lib/shelf-setup";
import { getOnboardingSetupState } from "@/lib/server/onboarding";
import {
  averageBasket,
  bucketNetSalesByDhakaDay,
  fillSalesByDay,
  last7DaysRange,
  monthRanges,
  previousDay,
  revenueLast7Days,
  trendPercent,
  type RevenueDayPoint,
} from "@/lib/dashboard";
import { medicineDisplayName } from "@/lib/search";
import { shortBatchNo } from "@/lib/medicine-labels";
import { getMySubscription } from "@/lib/server/subscriptions";
import { formatBDT } from "@/lib/money";
import { formatDateBD, formatDateTimeBD, todayDhakaISO } from "@/lib/dates";
import { getServerDictionary, getServerLocale } from "@/lib/i18n/server";
import {
  getActiveMembershipForUser,
  getCurrentRole,
} from "@/lib/server/membership";
import { canPerformForOrg } from "@/lib/server/module-access";
import { listSales, listTodaySales } from "@/lib/server/sales";
import { getReturnsTotalsBySaleId } from "@/lib/server/returns";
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
 * Owner/Manager see the full dashboard. Staff see today's sales,
 * the average basket, the last-7-days revenue chart and recent
 * sales only — stock value, expiry and low-stock detail stay
 * with the roles that manage inventory. When the pharmacy has no
 * data yet, every figure is honestly 0 and the page points at the
 * first step (add a medicine / open the POS).
 */
export default async function DashboardPage() {
  // todayDhakaISO() reads the clock before any dynamic data access,
  // so mark this page dynamic first (same pattern as the reports hub).
  await connection();
  const t = await getServerDictionary();
  const locale = await getServerLocale();

  const today = todayDhakaISO();
  const { from: sevenDaysFrom } = last7DaysRange(today);
  const { monthStart, prevStart, prevEnd } = monthRanges(today);
  const yesterday = previousDay(today);
  const [role, membership] = await Promise.all([
    getCurrentRole(),
    getActiveMembershipForUser(),
  ]);
  const canViewReports = membership
    ? await canPerformForOrg(membership.organization_id, role, "reports.view")
    : false;
  // Cost visibility (Feature 8): profit and margin are Owner-only
  // — the Manager sees the same reports area, but without the
  // profit card, the margin subtext, or the gross/net profit rows
  // in the business summary below. Sales, purchases and stock
  // figures are unchanged for the Manager.
  const canViewCost = membership
    ? await canPerformForOrg(membership.organization_id, role, "cost.view")
    : false;
  const subscription = canViewReports ? await getMySubscription() : null;
  const planEnd =
    subscription?.status === "trial"
      ? subscription.trial_ends_at
      : subscription?.current_period_end;
  const planDaysLeft = planEnd
    ? Math.max(
        0,
        Math.ceil((Date.parse(planEnd) - Date.parse(today)) / 86400000),
      )
    : null;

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
  let revenue7Points: RevenueDayPoint[] = [];
  let topSelling: Awaited<ReturnType<typeof getTopSelling>> = [];
  let stockSummary: Awaited<ReturnType<typeof getStockSummary>> | null = null;
  let paymentSummary: Awaited<ReturnType<typeof getPaymentSummary>> | null =
    null;
  let expiryAlerts: ExpiryRow[] = [];
  let recent: SaleRow[] = [];
  let saleCount = 0;
  let onboardingSetup: Awaited<
    ReturnType<typeof getOnboardingSetupState>
  > | null = null;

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
      salesLast7Days,
      top,
      stock,
      payment,
      expiring,
      expired,
      sales,
      setup,
    ] = await Promise.all([
      getSalesSummary(null, today, today),
      getSalesSummary(null, yesterday, yesterday),
      getSalesSummary(null, monthStart, today),
      getSalesSummary(null, prevStart, prevEnd),
      getPurchasesSummary(null, monthStart, today),
      getPurchasesSummary(null, prevStart, prevEnd),
      getExpensesSummary(null, monthStart, today),
      getSalesByDay(null, monthStart, today),
      getSalesByDay(null, sevenDaysFrom, today),
      getTopSelling(null, monthStart, today, 5),
      getStockSummary(null),
      getPaymentSummary(null, monthStart, today),
      getExpiry(null, "30"),
      getExpiry(null, "expired"),
      listSales(),
      getOnboardingSetupState(),
    ]);
    todayNet = todaySummary.net_sales;
    todayCount = todaySummary.sale_count;
    todayTrend = trendPercent(todaySummary.net_sales, yesterdaySummary.net_sales);
    monthNet = monthSummary.net_sales;
    monthTrend = trendPercent(monthSummary.net_sales, lastMonthSummary.net_sales);
    monthGrossProfit = monthSummary.gross_profit ?? 0;
    monthCount = monthSummary.sale_count;
    purchasesTotal = purchasesMonth.total;
    purchasesCount = purchasesMonth.purchase_count;
    purchasesTrend = trendPercent(
      purchasesMonth.total,
      purchasesLastMonth.total,
    );
    expensesTotal = expensesMonth.total;
    chartPoints = fillSalesByDay(salesByDay, monthStart, today);
    revenue7Points = revenueLast7Days(salesLast7Days, today, locale);
    topSelling = top;
    stockSummary = stock;
    paymentSummary = payment;
    expiryAlerts = [...expiring, ...expired]
      .sort((a, b) => a.expiry_date.localeCompare(b.expiry_date))
      .slice(0, 5);
    recent = sales.slice(0, 5);
    // Sale statuses are only "completed" and "returned", so any sale
    // row means the pharmacy has made a sale — a sale that was later
    // returned still counts as a first sale.
    saleCount = sales.length;
    onboardingSetup = setup;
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
    // returns the same way the report does (sale-date basis). One
    // returns lookup covers today, this month and the last 7 days
    // (the 7-day chart follows the "Sales today" card's visibility:
    // every role that sees today's revenue sees the week too).
    const returnsFrom =
      sevenDaysFrom < monthStart ? sevenDaysFrom : monthStart;
    const returnsBySaleId = await getReturnsTotalsBySaleId(
      sales
        .filter(
          (row) =>
            row.status === "completed" &&
            row.created_at >= `${returnsFrom}T00:00:00+06:00`,
        )
        .map((row) => row.id),
    );
    const returnsFor = (rows: SaleRow[]) =>
      rows.reduce(
        (sum, row) => sum + (returnsBySaleId.get(row.id) ?? 0),
        0,
      );
    todayNet =
      todayRows.reduce((sum, row) => sum + row.total, 0) -
      returnsFor(todayRows);
    todayCount = todayRows.length;
    monthNet =
      monthRows.reduce((sum, row) => sum + row.total, 0) -
      returnsFor(monthRows);
    revenue7Points = revenueLast7Days(
      bucketNetSalesByDhakaDay(sales, returnsBySaleId, sevenDaysFrom, today),
      today,
      locale,
    );
    recent = sales.slice(0, 5);
  }

  const hasData = todayCount > 0 || recent.length > 0;
  const lowStockCount = stockSummary
    ? stockSummary.low_stock +
      stockSummary.out_of_stock +
      stockSummary.expired
    : 0;
  // Onboarding checklist (Owner/Manager only — staff never see it):
  // sellable stock is the unexpired batches with quantity on hand,
  // i.e. the in-stock + low-stock buckets of the same summary the
  // donut shows. The checklist shows only while a step is undone, so
  // an established pharmacy never sees it.
  const checklist =
    canViewReports && onboardingSetup
      ? evaluateOnboardingChecklist({
          role,
          profileComplete: onboardingSetup.profileComplete,
          medicineCount: onboardingSetup.medicineCount,
          sellableBatches: stockSummary
            ? stockSummary.in_stock + stockSummary.low_stock
            : 0,
          saleCount,
        })
      : null;
  // Welcome setup banner: a pharmacy with no medicines and no
  // sellable stock yet, until "I'll look around first" dismisses
  // it (migration 0047). /setup stays reachable from the checklist
  // link below and the Medicines page after dismissal.
  const showWelcome =
    onboardingSetup !== null &&
    shouldShowWelcome({
      role,
      medicineCount: onboardingSetup.medicineCount,
      sellableBatches: stockSummary
        ? stockSummary.in_stock + stockSummary.low_stock
        : 0,
      dismissedAt: onboardingSetup.welcomeDismissedAt,
    });
  const margin =
    monthNet > 0 ? (monthGrossProfit / monthNet) * 100 : null;
  const netProfit = monthGrossProfit - expensesTotal;
  const maxTopRevenue = topSelling[0]?.revenue ?? 0;
  // Average basket divides the very figures on the "Sales today"
  // card, so it can never disagree with it. It follows that card's
  // visibility: every role sees both.
  const avgBasket = averageBasket(todayNet, todayCount);
  // KPI cards in the row: sales today, average basket and sales
  // this month for everyone; purchases and low stock with
  // reports.view; profit only with cost.view. The xl column count
  // follows the card count so the row never leaves a hole.
  const kpiGridCols = !canViewReports
    ? "xl:grid-cols-3"
    : canViewCost
      ? "xl:grid-cols-6"
      : "xl:grid-cols-5";

  return (
    <div>
      <PageHeader
        title={t.nav.dashboard}
        description={t.dashboard.todayAt.replace(
          "{date}",
          formatDateBD(today),
        )}
      />

      <div className="mb-4 flex flex-wrap items-center gap-2 sm:mb-6">
        <Button asChild size="sm" className="h-10 rounded-full px-4">
          <Link href="/pos">
            <ShoppingCart className="size-4" />
            {t.dashboard.openPos}
          </Link>
        </Button>
        {canViewReports && (
          <>
            <Button
              asChild
              size="sm"
              variant="outline"
              className="h-10 rounded-full px-4"
            >
              <Link href="/medicines/new">
                <PackagePlus className="size-4" />
                {t.inventory.addMedicine}
              </Link>
            </Button>
            <Button
              asChild
              size="sm"
              variant="outline"
              className="h-10 rounded-full px-4"
            >
              <Link href="/purchases/new">
                <Plus className="size-4" />
                {t.nav.purchases}
              </Link>
            </Button>
          </>
        )}
        {subscription && planDaysLeft !== null && (
          <Link
            href="/settings/subscription"
            className="ml-auto inline-flex h-10 items-center gap-1.5 rounded-full bg-amber-50 px-3.5 text-xs font-medium text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
          >
            <Crown className="size-4" />
            {subscription.status === "trial"
              ? t.dashboard.planTrial.replace("{n}", String(planDaysLeft))
              : t.dashboard.planDaysLeft
                  .replace(
                    "{plan}",
                    subscription.plan.charAt(0).toUpperCase() +
                      subscription.plan.slice(1),
                  )
                  .replace("{n}", String(planDaysLeft))}
          </Link>
        )}
      </div>

      {showWelcome && (
        <Card className="mb-6">
          <CardHeader>
            <CardTitle>{t.welcomeSetup.bannerTitle}</CardTitle>
            <CardDescription>{t.welcomeSetup.bannerBody}</CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild>
              <Link href="/setup">{t.welcomeSetup.bannerOpen}</Link>
            </Button>
          </CardContent>
        </Card>
      )}

      {checklist?.show && (
        <div className="mb-6">
          <OnboardingChecklist
            steps={checklist.steps}
            doneCount={checklist.doneCount}
            totalCount={checklist.totalCount}
            labels={{
              title: t.dashboard.onboarding.title,
              description: t.dashboard.onboarding.description,
              stepsDone: t.dashboard.onboarding.stepsDone,
              minutes: t.dashboard.onboarding.minutes,
              open: t.dashboard.onboarding.open,
              done: t.dashboard.onboarding.done,
              stepTitles: {
                profile: t.dashboard.onboarding.profileTitle,
                medicines: t.dashboard.onboarding.medicinesTitle,
                stock: t.dashboard.onboarding.stockTitle,
                sale: t.dashboard.onboarding.saleTitle,
              },
              stepHints: {
                profile: t.dashboard.onboarding.profileHint,
                medicines: t.dashboard.onboarding.medicinesHint,
                stock: t.dashboard.onboarding.stockHint,
                sale: t.dashboard.onboarding.saleHint,
              },
              setupLink: t.welcomeSetup.checklistLink,
            }}
          />
        </div>
      )}

      <div
        className={cn(
          "grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3",
          kpiGridCols,
        )}
      >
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
          icon={ShoppingBasket}
          label={t.dashboard.avgBasket}
          value={formatBDT(avgBasket)}
          trend={null}
          subtext={
            todayCount === 0
              ? t.dashboard.noSalesToday
              : t.dashboard.avgBasketSub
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
            {canViewCost ? (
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
            ) : null}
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

      <Card className="mt-6">
        <CardHeader>
          <CardTitle>{t.dashboard.revenue7Days}</CardTitle>
          <CardDescription>{t.dashboard.revenue7DaysDesc}</CardDescription>
        </CardHeader>
        <CardContent>
          <Revenue7DaysChart
            data={revenue7Points}
            netLabel={t.dashboard.revenue}
          />
        </CardContent>
      </Card>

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
                          <span className="min-w-0 flex-1 truncate font-medium">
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
                              {t.dashboard.batch} {shortBatchNo(row.batch_no) ?? row.batch_no} ·{" "}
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
                {paymentSummary.outstanding > 0 && (
                  <Link
                    href="/debtors"
                    className="mt-4 flex items-center gap-2 rounded-xl bg-red-50 px-3 py-2.5 text-sm font-medium text-red-700 dark:bg-red-950/60 dark:text-red-300"
                  >
                    <Wallet className="size-4 shrink-0" />
                    <span className="min-w-0 flex-1">
                      {t.dashboard.duesOutstanding}{" "}
                      {formatBDT(paymentSummary.outstanding)}
                    </span>
                    <span className="shrink-0 text-xs">
                      {t.dashboard.viewDues}
                    </span>
                    <ChevronRight className="size-4 shrink-0" />
                  </Link>
                )}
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
                  ...(canViewCost
                    ? [
                        {
                          label: t.dashboard.grossProfit,
                          value: formatBDT(monthGrossProfit),
                        },
                        {
                          label: t.dashboard.netProfit,
                          value: formatBDT(netProfit),
                          danger: netProfit < 0,
                        },
                      ]
                    : []),
                  {
                    label: t.dashboard.transactions,
                    value: String(monthCount + purchasesCount),
                  },
                ].map((item) => (
                  <div
                    key={item.label}
                    className="min-w-0 rounded-xl bg-muted/50 px-3 py-2.5"
                  >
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
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">
                          {sale.invoice_no}
                        </span>
                        <span className="block text-xs text-muted-foreground">
                          {formatDateTimeBD(sale.created_at)} ·{" "}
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
                      </span>
                      <span className="shrink-0 font-semibold tabular-nums">
                        {formatBDT(sale.total)}
                      </span>
                      <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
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

      {!hasData && !checklist?.show && (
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
