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
import { HubLinkCard } from "@/components/layout/hub-link-card";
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
      icon: Receipt,
    },
    ...(canViewCost
      ? [
          {
            href: "/reports/profit",
            title: t.reports.links.profit.title,
            icon: TrendingUp,
          },
        ]
      : []),
    {
      href: "/reports/purchases",
      title: t.reports.links.purchases.title,
      icon: ShoppingBag,
    },
    {
      href: "/reports/stock",
      title: t.reports.links.stock.title,
      icon: Boxes,
    },
    {
      href: "/reports/expiry",
      title: t.reports.links.expiry.title,
      icon: CalendarClock,
    },
    {
      href: "/reports/suppliers",
      title: t.reports.links.suppliers.title,
      icon: Truck,
    },
  ];

  return (
    <div>
      <PageHeader title={t.pages.reports.title} />

      <div className="mb-4 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        <Card>
          <CardContent className="p-3.5">
            <p className="truncate text-xs text-muted-foreground">
              {t.dashboard.salesToday}
            </p>
            <p className="mt-0.5 break-words text-xl font-bold tabular-nums sm:text-2xl">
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
          <CardContent className="p-3.5">
            <p className="truncate text-xs text-muted-foreground">
              {t.dashboard.salesThisMonth}
            </p>
            <p className="mt-0.5 break-words text-xl font-bold tabular-nums sm:text-2xl">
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
          <CardContent className="p-3.5">
            <p className="truncate text-xs text-muted-foreground">
              {t.dashboard.expiring30}
            </p>
            <p className="mt-0.5 break-words text-xl font-bold tabular-nums sm:text-2xl">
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
          <CardContent className="p-3.5">
            <p className="truncate text-xs text-muted-foreground">
              {t.reports.supplierOutstanding}
            </p>
            <p className="mt-0.5 break-words text-xl font-bold tabular-nums sm:text-2xl">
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
          <CardContent className="p-3.5">
            <p className="mb-1 text-[15px] font-semibold">
              {t.reports.lowestStockNow}
            </p>
            <ul className="divide-y text-sm">
              {lowStock.map((row) => (
                <li
                  key={`${row.medicine_id}-${row.batch_no}`}
                  className="flex min-w-0 items-center justify-between gap-3 py-2.5 last:pb-0"
                >
                  <span className="min-w-0">
                    <span className="block truncate font-medium">
                      {medicineDisplayName(row.brand_name, row.strength)}
                    </span>
                    <span className="block truncate text-[13px] text-muted-foreground">
                      {t.dashboard.batch} {row.batch_no}
                    </span>
                  </span>
                  <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-xs font-medium tabular-nums text-muted-foreground">
                    {t.dashboard.left.replace(
                      "{n}",
                      String(row.quantity_on_hand),
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}

      <div className="grid gap-2.5 sm:grid-cols-2">
        {links.map((link) => (
          <HubLinkCard
            key={link.href}
            href={link.href}
            icon={link.icon}
            title={link.title}
          />
        ))}
      </div>
    </div>
  );
}
