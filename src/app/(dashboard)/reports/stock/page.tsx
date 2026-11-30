import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { getLowStock, getStockValue } from "@/lib/server/reports";
import { formatBDT } from "@/lib/money";
import { formatDateBD } from "@/lib/dates";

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

  return (
    <div>
      <PageHeader
        title="Current stock"
        description="What is on the shelves right now, valued at purchase price and at selling price."
      />
      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="pt-6">
            <p className="text-sm text-muted-foreground">Batches in stock</p>
            <p className="mt-1 text-2xl font-semibold">{value.batch_count}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <p className="text-sm text-muted-foreground">Total units</p>
            <p className="mt-1 text-2xl font-semibold">{value.total_units}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <p className="text-sm text-muted-foreground">
              Stock value (purchase price)
            </p>
            <p className="mt-1 text-2xl font-semibold">
              {formatBDT(value.stock_value_purchase)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <p className="text-sm text-muted-foreground">
              Stock value (selling price)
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
            No stock right now. Add a purchase to fill the shelves.
          </CardContent>
        </Card>
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="px-4 py-3 font-medium">Medicine</th>
                  <th className="px-4 py-3 font-medium">Batch</th>
                  <th className="px-4 py-3 font-medium">Expiry</th>
                  <th className="px-4 py-3 text-right font-medium">Left</th>
                  <th className="px-4 py-3 text-right font-medium">Price</th>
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
                        {row.brand_name}
                        {row.strength ? ` ${row.strength}` : ""}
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
