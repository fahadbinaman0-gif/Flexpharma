import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { formatBDT } from "@/lib/money";
import { medicineDisplayName } from "@/lib/search";
import { formatDateBD, todayDhakaISO } from "@/lib/dates";
import { stockStatus, type StockStatus } from "@/lib/validation/inventory";
import { listBatches } from "@/lib/server/inventory";
import { getCurrentRole } from "@/lib/server/membership";
import { canPerform } from "@/lib/server/permissions";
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
  expired: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300",
  out_of_stock: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300",
  low_stock: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
  in_stock: "bg-brand-100 text-brand-800",
};

export default async function InventoryPage({
  searchParams,
}: {
  searchParams?: Promise<{ status?: string }>;
}) {
  const params = (await searchParams) ?? {};
  const batches = await listBatches();
  const totalStock = batches.reduce((sum, b) => sum + b.quantity_on_hand, 0);
  const t = await getServerDictionary();
  // Cost visibility (Feature 8): the expired card's "value locked
  // in expired stock" is a purchase-price figure, so only the
  // Owner sees it — everyone else sees the expired units instead.
  const role = await getCurrentRole();
  const canViewCost = canPerform(role, "cost.view");
  const today = todayDhakaISO();
  const counts: Record<StockStatus, number> = {
    expired: 0,
    out_of_stock: 0,
    low_stock: 0,
    in_stock: 0,
  };
  // Per-status detail for the summary cards (user, 2026-12-05: the
  // cards looked empty — just a number and a pill on white). Units on
  // hand for the stock statuses, the distinct medicines to reorder
  // for out of stock, and the value locked in expired stock.
  const units: Record<StockStatus, number> = {
    expired: 0,
    out_of_stock: 0,
    low_stock: 0,
    in_stock: 0,
  };
  const value: Record<StockStatus, number> = {
    expired: 0,
    out_of_stock: 0,
    low_stock: 0,
    in_stock: 0,
  };
  const outMedicineIds = new Set<string>();
  for (const batch of batches) {
    const status = stockStatus(
      batch.quantity_on_hand,
      batch.medicines.min_stock ?? 10,
      batch.expiry_date,
      today,
    );
    counts[status]++;
    units[status] += batch.quantity_on_hand;
    // Cost value is only computed for roles that may see it
    // (Feature 8) — the expired card shows it, nothing else does.
    if (canViewCost) {
      value[status] +=
        batch.quantity_on_hand * Number(batch.purchase_price);
    }
    if (status === "out_of_stock") outMedicineIds.add(batch.medicine_id);
  }
  const statusLabel: Record<StockStatus, string> = {
    expired: t.dashboard.expired,
    out_of_stock: t.dashboard.outOfStock,
    low_stock: t.dashboard.lowStock,
    in_stock: t.dashboard.inStock,
  };
  // Status filter (user, 2026-12-08: the dashboard low-stock card
  // links here): ?status=attention is the dashboard count — low +
  // out of stock + expired — or one status on its own. Anything
  // else shows every batch, as before. The summary counts stay
  // global; only the table below is filtered.
  const ATTENTION_STATUSES: StockStatus[] = [
    "low_stock",
    "out_of_stock",
    "expired",
  ];
  const rawStatus = params.status;
  const filter: { statuses: StockStatus[]; label: string } | null =
    rawStatus === "attention"
      ? { statuses: ATTENTION_STATUSES, label: t.dashboard.lowStockItems }
      : rawStatus === "low_stock" ||
          rawStatus === "out_of_stock" ||
          rawStatus === "expired" ||
          rawStatus === "in_stock"
        ? { statuses: [rawStatus], label: statusLabel[rawStatus] }
        : null;
  const visibleBatches =
    filter === null
      ? batches
      : batches.filter((batch) =>
          filter.statuses.includes(
            stockStatus(
              batch.quantity_on_hand,
              batch.medicines.min_stock ?? 10,
              batch.expiry_date,
              today,
            ),
          ),
        );
  const summary: { status: StockStatus; count: number; sub: string }[] = [
    {
      status: "in_stock",
      count: counts.in_stock,
      sub: `${units.in_stock} ${t.inventory.unitsOnHand}`,
    },
    {
      status: "low_stock",
      count: counts.low_stock,
      sub: `${units.low_stock} ${t.inventory.unitsOnHand}`,
    },
    {
      status: "out_of_stock",
      count: counts.out_of_stock,
      sub:
        outMedicineIds.size === 1
          ? t.inventory.reorderOne
          : t.inventory.reorderMany.replace(
              "{n}",
              String(outMedicineIds.size),
            ),
    },
    {
      status: "expired",
      count: counts.expired,
      sub: canViewCost
        ? `${t.reports.expiryValue}: ${formatBDT(value.expired)}`
        : `${units.expired} ${t.inventory.unitsOnHand}`,
    },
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
        {summary.map(({ status, count, sub }) => (
          <Link
            key={status}
            href={`/inventory?status=${status}`}
            aria-label={statusLabel[status]}
            className="block rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700"
          >
            <Card className="h-full transition-shadow hover:shadow-md">
              <CardContent className="pt-4">
                <p className="text-2xl font-bold">{count}</p>
              <p>
                <span
                  className={`inline-block rounded px-1.5 py-0.5 text-xs font-medium ${PILL_CLASS[status]}`}
                >
                  {statusLabel[status]}
                </span>
              </p>
              <p className="mt-1 text-sm text-muted-foreground">{sub}</p>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>

      {filter ? (
        <p className="mb-4 text-sm text-muted-foreground">
          {t.inventory.showingFilter.replace("{status}", filter.label)}
          {" · "}
          <Link
            href="/inventory"
            className="font-medium text-brand-700 hover:underline"
          >
            {t.inventory.showAllBatches}
          </Link>
        </p>
      ) : null}

      {visibleBatches.length === 0 ? (
        <Card>
          <CardContent className="pt-6 text-sm leading-relaxed text-muted-foreground">
            {filter ? t.inventory.noFilteredBatches : t.inventory.noBatches}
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
                {visibleBatches.map((batch) => {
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
                          {medicineDisplayName(
                            batch.medicines.brand_name,
                            batch.medicines.strength,
                          )}
                        </Link>
                        <span className="block text-xs text-muted-foreground">
                          {[
                            batch.medicines.generic_name,
                            batch.medicines.dosage_form,
                          ]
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
                            days <= 30 ? "font-medium text-red-700 dark:text-red-400" : "text-muted-foreground"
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
