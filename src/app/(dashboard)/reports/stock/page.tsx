import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { BackLink } from "@/components/layout/back-link";
import { PageHeader } from "@/components/layout/page-header";
import { getLowStock, getStockValue } from "@/lib/server/reports";
import { getCurrentRole } from "@/lib/server/membership";
import { canPerform } from "@/lib/server/permissions";
import { formatBDT } from "@/lib/money";
import { medicineDisplayName } from "@/lib/search";
import { formatDateBD } from "@/lib/dates";
import { getServerDictionary } from "@/lib/i18n/server";

/**
 * Current stock report (Phase 6). Stock value at purchase price
 * and at selling price, and the lowest-stock batches first — so
 * the pharmacy can reorder before a shelf runs empty.
 */
export default async function StockReportPage() {
  const [value, lowStock] = await Promise.all([
    getStockValue(null),
    getLowStock(null, 20),
  ]);
  const t = await getServerDictionary();
  // Cost visibility (Feature 8): the stock value at purchase price
  // is Owner-only. The card is dropped entirely for other roles —
  // no empty card, no "—" where a value is promised — and the
  // low-stock table below already shows selling prices only.
  const role = await getCurrentRole();
  const canViewCost = canPerform(role, "cost.view");

  return (
    <div>
      <BackLink href="/reports" label={t.reports.backToReports} />
      <PageHeader
        title={t.reports.links.stock.title}
        description={t.reports.stockDesc}
      />
      <div className="mb-4 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        <Card>
          <CardContent className="p-3.5">
            <p className="truncate text-xs text-muted-foreground">
              {t.reports.batchesInStock}
            </p>
            <p className="mt-0.5 break-words text-xl font-bold tabular-nums sm:text-2xl">{value.batch_count}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3.5">
            <p className="truncate text-xs text-muted-foreground">
              {t.reports.totalUnits}
            </p>
            <p className="mt-0.5 break-words text-xl font-bold tabular-nums sm:text-2xl">{value.total_units}</p>
          </CardContent>
        </Card>
        {canViewCost ? (
          <Card>
            <CardContent className="p-3.5">
              <p className="truncate text-xs text-muted-foreground">
                {t.reports.stockValuePurchase}
              </p>
              <p className="mt-0.5 break-words text-xl font-bold tabular-nums sm:text-2xl">
                {formatBDT(value.stock_value_purchase)}
              </p>
            </CardContent>
          </Card>
        ) : null}
        <Card className={canViewCost ? undefined : "col-span-2 lg:col-span-1"}>
          <CardContent className="p-3.5">
            <p className="truncate text-xs text-muted-foreground">
              {t.dashboard.stockValue}
            </p>
            <p className="mt-0.5 break-words text-xl font-bold tabular-nums sm:text-2xl">
              {formatBDT(value.stock_value_selling)}
            </p>
          </CardContent>
        </Card>
      </div>
      {lowStock.length === 0 ? (
        <Card>
          <CardContent className="p-4 text-sm leading-relaxed text-muted-foreground">
            {t.reports.noStock}
          </CardContent>
        </Card>
      ) : (
        <>
        <div className="flex flex-col gap-2.5 md:hidden">
          {lowStock.map((row) => (
            <Card key={`${row.medicine_id}-${row.batch_no}`} className="min-w-0">
              <CardContent className="flex min-w-0 items-center gap-3 p-3.5">
                <span className="min-w-0 flex-1">
                  <Link
                    href={`/medicines/${row.medicine_id}`}
                    className="block truncate text-[15px] font-semibold hover:underline"
                  >
                    {medicineDisplayName(row.brand_name, row.strength)}
                  </Link>
                  <span className="block truncate text-[13px] text-muted-foreground">
                    {t.inventory.batchNo} {row.batch_no} ·{" "}
                    {t.inventory.expiryDate} {formatDateBD(row.expiry_date)}
                  </span>
                </span>
                <span className="shrink-0 text-right">
                  <span className="block text-[15px] font-bold tabular-nums">
                    {row.quantity_on_hand}
                  </span>
                  <span className="block text-[13px] tabular-nums text-muted-foreground">
                    {formatBDT(row.selling_price)}
                  </span>
                </span>
              </CardContent>
            </Card>
          ))}
        </div>
        <Card className="hidden md:block">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="px-4 py-3 font-medium">
                    {t.inventory.medicine}
                  </th>
                  <th className="px-4 py-3 font-medium">
                    {t.inventory.batchNo}
                  </th>
                  <th className="px-4 py-3 font-medium">
                    {t.inventory.expiryDate}
                  </th>
                  <th className="px-4 py-3 text-right font-medium">
                    {t.reports.leftHeader}
                  </th>
                  <th className="px-4 py-3 text-right font-medium">
                    {t.reports.priceHeader}
                  </th>
                </tr>
              </thead>
              <tbody>
                {lowStock.map((row) => (
                  <tr
                    key={`${row.medicine_id}-${row.batch_no}`}
                    className="border-b last:border-0"
                  >
                    <td className="px-4 py-3">
                      <Link
                        href={`/medicines/${row.medicine_id}`}
                        className="underline"
                      >
                        {medicineDisplayName(row.brand_name, row.strength)}
                      </Link>
                    </td>
                    <td className="px-4 py-3">{row.batch_no}</td>
                    <td className="px-4 py-3">
                      {formatDateBD(row.expiry_date)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {row.quantity_on_hand}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {formatBDT(row.selling_price)}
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
