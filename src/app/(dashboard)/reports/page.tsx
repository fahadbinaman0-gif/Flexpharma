import Link from "next/link";
import { connection } from "next/server";
import {
  Boxes,
  CalendarClock,
  Receipt,
  ShoppingBag,
  TrendingUp,
  Truck,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import {
  getExpiry,
  getLowStock,
  getSalesSummary,
} from "@/lib/server/reports";
import { getSupplierBalances, listSuppliers } from "@/lib/server/purchases";
import { getCurrentRole } from "@/lib/server/membership";
import { canPerform } from "@/lib/server/permissions";
import { formatBDT } from "@/lib/money";
import { medicineDisplayName } from "@/lib/search";
import { todayDhakaISO } from "@/lib/dates";
import { monthStart } from "@/lib/validation/reports";
import { getServerDictionary } from "@/lib/i18n/server";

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
  const t = await getServerDictionary();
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
  // Cost visibility (Feature 8): the profit report is Owner-only
  // (its page enforces reports.viewAll), so the link card is
  // hidden from Manager and Staff too — no dead end that promises
  // profit figures.
  const role = await getCurrentRole();
  const canViewCost = canPerform(role, "cost.view");

  const links = [
    {
      href: "/reports/sales",
      title: t.reports.links.sales.title,
      body: t.reports.links.sales.body,
      icon: Receipt,
    },
    ...(canViewCost
      ? [
          {
            href: "/reports/profit",
            title: t.reports.links.profit.title,
            body: t.reports.links.profit.body,
            icon: TrendingUp,
          },
        ]
      : []),
    {
      href: "/reports/purchases",
      title: t.reports.links.purchases.title,
      body: t.reports.links.purchases.body,
      icon: ShoppingBag,
    },
    {
      href: "/reports/stock",
      title: t.reports.links.stock.title,
      body: t.reports.links.stock.body,
      icon: Boxes,
    },
    {
      href: "/reports/expiry",
      title: t.reports.links.expiry.title,
      body: t.reports.links.expiry.body,
      icon: CalendarClock,
    },
    {
      href: "/reports/suppliers",
      title: t.reports.links.suppliers.title,
      body: t.reports.links.suppliers.body,
      icon: Truck,
    },
  ];

  return (
    <div>
      <PageHeader
        title={t.pages.reports.title}
        description={t.pages.reports.description}
      />

      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="pt-6">
            <p className="text-sm text-muted-foreground">
              {t.dashboard.salesToday}
            </p>
            <p className="mt-1 text-2xl font-semibold">
              {formatBDT(todaySales.net_sales)}
            </p>
            <p className="text-xs text-muted-foreground">
              {todaySales.sale_count}{" "}
              {todaySales.sale_count === 1
                ? t.dashboard.sale
                : t.dashboard.sales}{" "}
              ·{" "}
              {t.reports.discounts.replace(
                "{amount}",
                formatBDT(todaySales.discounts),
              )}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <p className="text-sm text-muted-foreground">
              {t.dashboard.salesThisMonth}
            </p>
            <p className="mt-1 text-2xl font-semibold">
              {formatBDT(monthSales.net_sales)}
            </p>
            <p className="text-xs text-muted-foreground">
              {monthSales.sale_count}{" "}
              {monthSales.sale_count === 1
                ? t.dashboard.sale
                : t.dashboard.sales}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <p className="text-sm text-muted-foreground">
              {t.dashboard.expiring30}
            </p>
            <p className="mt-1 text-2xl font-semibold">
              {expiring.length}{" "}
              {expiring.length === 1
                ? t.inventory.batchOne
                : t.inventory.batchesMany}
            </p>
            <p className="text-xs text-muted-foreground">
              <Link href="/reports/expiry" className="underline">
                {t.reports.seeExpiry}
              </Link>
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <p className="text-sm text-muted-foreground">
              {t.reports.supplierOutstanding}
            </p>
            <p className="mt-1 text-2xl font-semibold">
              {formatBDT(outstanding)}
            </p>
            <p className="text-xs text-muted-foreground">
              {suppliers.length}{" "}
              {suppliers.length === 1
                ? t.reports.supplier
                : t.reports.suppliers}
            </p>
          </CardContent>
        </Card>
      </div>

      {lowStock.length > 0 ? (
        <Card className="mb-4">
          <CardContent className="pt-6">
            <p className="mb-3 text-sm font-medium">
              {t.reports.lowestStockNow}
            </p>
            <ul className="space-y-1 text-sm">
              {lowStock.map((row) => (
                <li key={`${row.medicine_id}-${row.batch_no}`}>
                  {medicineDisplayName(row.brand_name, row.strength)} —{" "}
                  {t.dashboard.batch}{" "}
                  {row.batch_no}:{" "}
                  {t.dashboard.left.replace(
                    "{n}",
                    String(row.quantity_on_hand),
                  )}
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
                <link.icon
                  className="mb-3 size-5 text-brand-700"
                  aria-hidden="true"
                />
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
