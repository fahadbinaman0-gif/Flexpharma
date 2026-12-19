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
      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="pt-6">
            <p className="text-sm text-muted-foreground">
              {t.reports.batchesInStock}
            </p>
            <p className="mt-1 text-2xl font-semibold">{value.batch_count}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <p className="text-sm text-muted-foreground">
              {t.reports.totalUnits}
            </p>
            <p className="mt-1 text-2xl font-semibold">{value.total_units}</p>
          </CardContent>
        </Card>
        {canViewCost ? (
          <Card>
            <CardContent className="pt-6">
              <p className="text-sm text-muted-foreground">
                {t.reports.stockValuePurchase}
              </p>
              <p className="mt-1 text-2xl font-semibold">
                {formatBDT(value.stock_value_purchase)}
              </p>
            </CardContent>
          </Card>
        ) : null}
        <Card>
          <CardContent className="pt-6">
            <p className="text-sm text-muted-foreground">
              {t.dashboard.stockValue}
            </p>
            <p className="mt-1 text-2xl font-semibold">
              {formatBDT(value.stock_value_selling)}
            </p>
          </CardContent>
        </Card>
      </div>
      {lowStock.length === 0 ? (
        <Card>
          <CardContent className="pt-6 text-sm leading-relaxed text-muted-foreground">
            {t.reports.noStock}
          </CardContent>
        </Card>
      ) : (
        <Card>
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
      )}
    </div>
  );
}
