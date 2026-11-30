import { connection } from "next/server";
import Link from "next/link";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { formatBDT } from "@/lib/money";
import { formatDateBD, formatDateTimeBD, todayDhakaISO } from "@/lib/dates";
import { getCurrentRole } from "@/lib/server/membership";
import { canPerform } from "@/lib/server/permissions";
import { listSales, listTodaySales } from "@/lib/server/sales";
import {
  getExpiry,
  getLowStock,
  getSalesSummary,
  getStockValue,
  type LowStockRow,
} from "@/lib/server/reports";
import type { SaleRow } from "@/lib/supabase/database.types";

/**
 * Dashboard — the pharmacy's day at a glance.
 *
 * Owner/Manager see sales today + this month, stock value, batches
 * expiring within 30 days, the lowest-stock batches and recent sales.
 * Staff see today's sales and recent sales only — stock value, expiry
 * and low-stock detail stay with the roles that manage inventory.
 * When the pharmacy has no data yet, every figure is honestly 0 and
 * the page points at the first step (add a medicine / open the POS).
 */
export default async function DashboardPage() {
  // todayDhakaISO() reads the clock before any dynamic data access,
  // so mark this page dynamic first (same pattern as the reports hub).
  await connection();

  const today = todayDhakaISO();
  const monthStart = `${today.slice(0, 7)}-01`;
  const role = await getCurrentRole();
  const canViewReports = canPerform(role, "reports.view");

  let todayNet = 0;
  let todayCount = 0;
  let monthNet = 0;
  let stockSelling: number | null = null;
  let expiringCount: number | null = null;
  let lowStock: LowStockRow[] | null = null;
  let recent: SaleRow[] = [];

  if (canViewReports) {
    const [todaySummary, monthSummary, stock, expiring, low, sales] =
      await Promise.all([
        getSalesSummary(null, today, today),
        getSalesSummary(null, monthStart, today),
        getStockValue(null),
        getExpiry(null, "30"),
        getLowStock(null, 5),
        listSales(),
      ]);
    todayNet = todaySummary.net_sales;
    todayCount = todaySummary.sale_count;
    monthNet = monthSummary.net_sales;
    stockSelling = stock.stock_value_selling;
    expiringCount = expiring.length;
    lowStock = low;
    recent = sales.slice(0, 5);
  } else {
    const [todayRows, sales] = await Promise.all([
      listTodaySales(),
      listSales(),
    ]);
    todayNet = todayRows.reduce((sum, row) => sum + row.total, 0);
    todayCount = todayRows.length;
    monthNet = sales
      .filter(
        (row) =>
          row.status === "completed" &&
          row.created_at >= `${monthStart}T00:00:00+06:00`,
      )
      .reduce((sum, row) => sum + row.total, 0);
    recent = sales.slice(0, 5);
  }

  const hasData = todayCount > 0 || recent.length > 0;

  return (
    <div>
      <PageHeader
        title="Dashboard"
        description={`${formatDateBD(today)} — today at your pharmacy`}
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader>
            <CardDescription>Sales today</CardDescription>
            <CardTitle className="text-2xl">{formatBDT(todayNet)}</CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            {todayCount === 0
              ? "No sales yet today"
              : `${todayCount} sale${todayCount === 1 ? "" : "s"}`}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription>Sales this month</CardDescription>
            <CardTitle className="text-2xl">{formatBDT(monthNet)}</CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            {formatDateBD(monthStart)} to {formatDateBD(today)}
          </CardContent>
        </Card>
        {stockSelling !== null && (
          <Card>
            <CardHeader>
              <CardDescription>Stock value (selling price)</CardDescription>
              <CardTitle className="text-2xl">
                {formatBDT(stockSelling)}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground">
              <Link href="/reports/stock" className="hover:text-brand-700">
                See the stock report
              </Link>
            </CardContent>
          </Card>
        )}
        {expiringCount !== null && (
          <Card>
            <CardHeader>
              <CardDescription>Expiring within 30 days</CardDescription>
              <CardTitle className="text-2xl">{expiringCount}</CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground">
              {expiringCount === 0 ? (
                "Nothing expiring soon"
              ) : (
                <Link href="/reports/expiry" className="hover:text-brand-700">
                  See the expiring batches
                </Link>
              )}
            </CardContent>
          </Card>
        )}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Recent sales</CardTitle>
            <CardDescription>
              {recent.length === 0
                ? "No sales yet — the first sale will appear here"
                : "Your latest completed and returned sales"}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {recent.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Open the POS and record your first sale.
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
                          ? "Returned"
                          : sale.payment_method}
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

        {lowStock !== null ? (
          <Card>
            <CardHeader>
              <CardTitle>Lowest stock</CardTitle>
              <CardDescription>
                {lowStock.length === 0
                  ? "No batches in stock yet"
                  : "The batches running out first — reorder soon"}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {lowStock.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Add medicines and batches to see stock levels here.
                </p>
              ) : (
                <ul className="divide-y">
                  {lowStock.map((row) => (
                    <li
                      key={`${row.medicine_id}-${row.batch_no}`}
                      className="flex items-center gap-3 py-3 text-sm"
                    >
                      <span className="flex-1 font-medium">
                        {row.brand_name}
                        {row.strength ? ` ${row.strength}` : ""}
                      </span>
                      <span className="text-muted-foreground">
                        Batch {row.batch_no}
                      </span>
                      <span className="font-medium">
                        {row.quantity_on_hand} left
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardHeader>
              <CardTitle>Start selling</CardTitle>
              <CardDescription>
                Open the POS to record a sale — stock is deducted
                automatically, oldest batch first.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button asChild>
                <Link href="/pos">Open POS</Link>
              </Button>
            </CardContent>
          </Card>
        )}
      </div>

      {!hasData && (
        <p className="mt-6 text-sm text-muted-foreground">
          Your pharmacy is set up. Add your first medicine from{" "}
          <Link href="/medicines/new" className="font-medium text-brand-700">
            Medicines
          </Link>{" "}
          or load the demo data from the Medicines page to try the POS.
        </p>
      )}
    </div>
  );
}
