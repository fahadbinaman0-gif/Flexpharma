import Link from "next/link";
import { connection } from "next/server";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import {
  getExpiry,
  getLowStock,
  getSalesSummary,
} from "@/lib/server/reports";
import { getSupplierBalances, listSuppliers } from "@/lib/server/purchases";
import { formatBDT } from "@/lib/money";
import { todayDhakaISO } from "@/lib/dates";
import { monthStart } from "@/lib/validation/reports";

/**
 * Reports hub (Phase 6). Today's and this month's sales at a
 * glance, plus links to every report. Gross sales are never called
 * profit — the profit report (owner-only) shows the real
 * gross profit and net profit.
 */
export default async function ReportsPage() {
  // todayDhakaISO() reads the current time, so the page must render
  // at request time — connection() opts out of prerendering before
  // any Date is read (see src/lib/supabase/server.ts).
  await connection();
  const today = todayDhakaISO();
  const [todaySales, monthSales, expiring, lowStock, suppliers, balances] =
    await Promise.all([
      getSalesSummary(null, today, today),
      getSalesSummary(null, monthStart(today), today),
      getExpiry(null, "30"),
      getLowStock(null, 5),
      listSuppliers(),
      getSupplierBalances(),
    ]);
  const outstanding = suppliers.reduce(
    (sum, s) => sum + (balances[s.id] ?? 0),
    0,
  );

  const links = [
    {
      href: "/reports/sales",
      title: "Daily & monthly sales",
      body: "Sales by day, with gross sales, discounts and net sales.",
    },
    {
      href: "/reports/profit",
      title: "Profit",
      body: "Gross sales, discounts, COGS, gross profit, expenses and net profit. Owner only.",
    },
    {
      href: "/reports/purchases",
      title: "Purchases",
      body: "Confirmed purchases, what is paid and what is still due.",
    },
    {
      href: "/reports/stock",
      title: "Current stock",
      body: "Stock value at purchase and selling price, and the lowest stock.",
    },
    {
      href: "/reports/expiry",
      title: "Expiring & expired stock",
      body: "Batches expiring within 90, 60 or 30 days, and already expired.",
    },
    {
      href: "/reports/suppliers",
      title: "Supplier outstanding",
      body: "What is owed to each supplier.",
    },
  ];

  return (
    <div>
      <PageHeader
        title="Reports"
        description="Honest business reports. Sales revenue is never labelled as profit."
      />

      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="pt-6">
            <p className="text-sm text-muted-foreground">Sales today</p>
            <p className="mt-1 text-2xl font-semibold">
              {formatBDT(todaySales.net_sales)}
            </p>
            <p className="text-xs text-muted-foreground">
              {todaySales.sale_count} sale
              {todaySales.sale_count === 1 ? "" : "s"} ·{" "}
              {formatBDT(todaySales.discounts)} discounts
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <p className="text-sm text-muted-foreground">Sales this month</p>
            <p className="mt-1 text-2xl font-semibold">
              {formatBDT(monthSales.net_sales)}
            </p>
            <p className="text-xs text-muted-foreground">
              {monthSales.sale_count} sale
              {monthSales.sale_count === 1 ? "" : "s"}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <p className="text-sm text-muted-foreground">
              Expiring within 30 days
            </p>
            <p className="mt-1 text-2xl font-semibold">
              {expiring.length} batch{expiring.length === 1 ? "" : "es"}
            </p>
            <p className="text-xs text-muted-foreground">
              <Link href="/reports/expiry" className="underline">
                See the expiry report
              </Link>
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <p className="text-sm text-muted-foreground">
              Supplier outstanding
            </p>
            <p className="mt-1 text-2xl font-semibold">
              {formatBDT(outstanding)}
            </p>
            <p className="text-xs text-muted-foreground">
              {suppliers.length} supplier{suppliers.length === 1 ? "" : "s"}
            </p>
          </CardContent>
        </Card>
      </div>

      {lowStock.length > 0 ? (
        <Card className="mb-4">
          <CardContent className="pt-6">
            <p className="mb-3 text-sm font-medium">Lowest stock right now</p>
            <ul className="space-y-1 text-sm">
              {lowStock.map((row) => (
                <li key={`${row.medicine_id}-${row.batch_no}`}>
                  {row.brand_name}
                  {row.strength ? ` ${row.strength}` : ""} — batch{" "}
                  {row.batch_no}: {row.quantity_on_hand} left
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2">
        {links.map((link) => (
          <Link key={link.href} href={link.href}>
            <Card className="h-full transition-colors hover:border-primary">
              <CardContent className="pt-6">
                <p className="font-medium">{link.title}</p>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                  {link.body}
                </p>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
