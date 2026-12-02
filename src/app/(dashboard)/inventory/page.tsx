import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { formatBDT } from "@/lib/money";
import { formatDateBD, todayDhakaISO } from "@/lib/dates";
import { stockStatus, type StockStatus } from "@/lib/validation/inventory";
import { listBatches } from "@/lib/server/inventory";
import { getServerDictionary } from "@/lib/i18n/server";

/**
 * Inventory list (Phase 3, redesigned in R3 from the CareVix
 * reference): every batch with its stock status against the
 * medicine's own minimum stock level, the minimum itself, and the
 * nearest expiry in days. Batches arrive expiry-first, so the top
 * of the table is always the most urgent stock. FEFO is only a
 * suggestion: the earliest-expiring batch with stock is the one to
 * use first.
 */
const PILL_CLASS: Record<StockStatus, string> = {
  expired: "bg-red-100 text-red-800",
  out_of_stock: "bg-red-100 text-red-800",
  low_stock: "bg-amber-100 text-amber-800",
  in_stock: "bg-emerald-100 text-emerald-800",
};

export default async function InventoryPage() {
  const batches = await listBatches();
  const totalStock = batches.reduce((sum, b) => sum + b.quantity_on_hand, 0);
  const t = await getServerDictionary();
  const today = todayDhakaISO();
  const counts: Record<StockStatus, number> = {
    expired: 0,
    out_of_stock: 0,
    low_stock: 0,
    in_stock: 0,
  };
  for (const batch of batches) {
    counts[
      stockStatus(
        batch.quantity_on_hand,
        batch.medicines.min_stock ?? 10,
        batch.expiry_date,
        today,
      )
    ]++;
  }
  const statusLabel: Record<StockStatus, string> = {
    expired: t.dashboard.expired,
    out_of_stock: t.dashboard.outOfStock,
    low_stock: t.dashboard.lowStock,
    in_stock: t.dashboard.inStock,
  };
  const summary: { status: StockStatus; count: number }[] = [
    { status: "in_stock", count: counts.in_stock },
    { status: "low_stock", count: counts.low_stock },
    { status: "out_of_stock", count: counts.out_of_stock },
    { status: "expired", count: counts.expired },
  ];

  return (
    <div>
      <PageHeader
        title={t.pages.inventory.title}
        description={`${t.pages.inventory.description} ${batches.length} ${
          batches.length === 1
            ? t.inventory.batchOne
            : t.inventory.batchesMany
        }, ${totalStock} ${t.inventory.unitsOnHand}.`}
      />
      <p className="mb-4 text-sm leading-relaxed text-muted-foreground">
        {t.inventory.fefoNote}
      </p>

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {summary.map(({ status, count }) => (
          <Card key={status}>
            <CardContent className="pt-4">
              <p className="text-2xl font-bold">{count}</p>
              <p>
                <span
                  className={`inline-block rounded px-1.5 py-0.5 text-xs font-medium ${PILL_CLASS[status]}`}
                >
                  {statusLabel[status]}
                </span>
              </p>
            </CardContent>
          </Card>
        ))}
      </div>

      {batches.length === 0 ? (
        <Card>
          <CardContent className="pt-6 text-sm leading-relaxed text-muted-foreground">
            {t.inventory.noBatches}
          </CardContent>
        </Card>
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b text-muted-foreground">
                  <th scope="col" className="px-4 py-3 font-medium">
                    {t.inventory.medicine}
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    {t.inventory.batchNo}
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    {t.inventory.stock}
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    {t.inventory.minStock}
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    {t.inventory.expiryDate}
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    {t.inventory.sellingPrice}
                  </th>
                </tr>
              </thead>
              <tbody>
                {batches.map((batch) => {
                  const status = stockStatus(
                    batch.quantity_on_hand,
                    batch.medicines.min_stock ?? 10,
                    batch.expiry_date,
                    today,
                  );
                  const days = Math.round(
                    (Date.parse(batch.expiry_date) - Date.parse(today)) /
                      86_400_000,
                  );
                  return (
                    <tr key={batch.id} className="border-b last:border-0">
                      <td className="px-4 py-3">
                        <Link
                          href={`/medicines/${batch.medicine_id}`}
                          className="font-medium text-brand-700 hover:underline"
                        >
                          {batch.medicines.brand_name}
                        </Link>
                        <span className="block text-xs text-muted-foreground">
                          {[batch.medicines.generic_name, batch.medicines.strength]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <Link
                          href={`/inventory/${batch.id}`}
                          className="font-medium text-brand-700 hover:underline"
                        >
                          {batch.batch_no}
                        </Link>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded px-1.5 py-0.5 text-xs font-medium ${PILL_CLASS[status]}`}
                        >
                          {statusLabel[status]}
                        </span>
                        <span className="block text-xs text-muted-foreground">
                          {batch.quantity_on_hand} {t.inventory.unitsOnHand}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        {batch.medicines.min_stock ?? 10}
                      </td>
                      <td className="px-4 py-3">
                        {formatDateBD(batch.expiry_date)}
                        <span
                          className={`block text-xs ${
                            days <= 30 ? "font-medium text-red-700" : "text-muted-foreground"
                          }`}
                        >
                          {days < 0
                            ? t.dashboard.expiredDaysAgo.replace(
                                "{n}",
                                String(-days),
                              )
                            : t.dashboard.daysLeft.replace("{n}", String(days))}
                        </span>
                      </td>
                      <td className="px-4 py-3">{formatBDT(batch.selling_price)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
