import Link from "next/link";
import {
  AlertTriangle,
  Boxes,
  CalendarX,
  CheckCircle2,
  PackageX,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import {
  PREMIUM_CARD,
  PREMIUM_HERO,
} from "@/components/inventory/premium-styles";
import { PageHeader } from "@/components/layout/page-header";
import { formatBDT } from "@/lib/money";
import { todayDhakaISO } from "@/lib/dates";
import {
  InventoryBatchList,
  type InventoryBatchListRow,
  type InventoryFilter,
} from "@/components/inventory/inventory-batch-list";
import { stockStatus, type StockStatus } from "@/lib/validation/inventory";
import { listBatches } from "@/lib/server/inventory";
import {
  getActiveMembershipForUser,
  getCurrentRole,
} from "@/lib/server/membership";
import { canPerformForOrg } from "@/lib/server/module-access";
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
const STATUS_ICON: Record<StockStatus, typeof CheckCircle2> = {
  in_stock: CheckCircle2,
  low_stock: AlertTriangle,
  out_of_stock: PackageX,
  expired: CalendarX,
};
const PILL_CLASS: Record<StockStatus, string> = {
  expired: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300",
  out_of_stock: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300",
  low_stock: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
  in_stock:
    "bg-teal-100 text-teal-800 dark:bg-teal-500/15 dark:text-teal-200",
};
const TILE_CLASS: Record<StockStatus, string> = {
  expired: "from-[#e05a7a] to-[#c93a5e] shadow-rose-700/25",
  out_of_stock: "from-[#e05a7a] to-[#c93a5e] shadow-rose-700/25",
  low_stock: "from-[#e8a13a] to-[#d97706] shadow-amber-700/25",
  in_stock: "from-[#0d9488] to-[#0b5578] shadow-teal-700/25",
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
  const [role, membership] = await Promise.all([
    getCurrentRole(),
    getActiveMembershipForUser(),
  ]);
  const canViewCost = membership
    ? await canPerformForOrg(membership.organization_id, role, "cost.view")
    : false;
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
      : rawStatus === "expiring"
        ? { statuses: [], label: t.inventory.expiringSoon }
        : rawStatus === "low_stock" ||
            rawStatus === "out_of_stock" ||
            rawStatus === "expired" ||
            rawStatus === "in_stock"
          ? { statuses: [rawStatus], label: statusLabel[rawStatus] }
          : null;
  const initialFilter: InventoryFilter =
    rawStatus === "attention" ||
    rawStatus === "low_stock" ||
    rawStatus === "out_of_stock" ||
    rawStatus === "expired" ||
    rawStatus === "expiring"
      ? rawStatus
      : "all";
  // Rows for the client list: selling-side fields only — the
  // purchase price stays on the server (cost is Owner-only).
  const visibleBatches: InventoryBatchListRow[] = batches.map((batch) => {
    const status = stockStatus(
      batch.quantity_on_hand,
      batch.medicines.min_stock ?? 10,
      batch.expiry_date,
      today,
    );
    const daysLeft = Math.round(
      (Date.parse(batch.expiry_date) - Date.parse(today)) / 86_400_000,
    );
    return {
      id: batch.id,
      medicineId: batch.medicine_id,
      batchNo: batch.batch_no,
      expiryDate: batch.expiry_date,
      quantity: batch.quantity_on_hand,
      sellingPrice: Number(batch.selling_price),
      minStock: batch.medicines.min_stock ?? 10,
      brandName: batch.medicines.brand_name,
      genericName: batch.medicines.generic_name,
      strength: batch.medicines.strength,
      dosageForm: batch.medicines.dosage_form,
      packSize: batch.medicines.pack_size,
      status,
      daysLeft,
      expiring:
        status !== "expired" && batch.quantity_on_hand > 0 && daysLeft <= 30,
    };
  });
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
        description={t.pages.inventory.description}
      />
      <section className={`${PREMIUM_HERO} mb-4 p-4 sm:p-5`}>
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -right-10 -top-14 size-36 rounded-full bg-teal-300/25 blur-2xl"
        />
        <div className="relative flex min-w-0 items-center gap-3.5">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-white/15 shadow-inner ring-1 ring-white/25 backdrop-blur">
            <Boxes className="size-6" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex max-w-full items-center rounded-full bg-white px-2.5 py-1 text-xs font-bold tabular-nums text-[#0b5578] shadow-sm">
                {batches.length}{" "}
                {batches.length === 1
                  ? t.inventory.batchOne
                  : t.inventory.batchesMany}
              </span>
              <span className="inline-flex max-w-full items-center rounded-full bg-white/15 px-2.5 py-1 text-xs font-semibold tabular-nums text-white ring-1 ring-inset ring-white/25">
                {totalStock} {t.inventory.unitsOnHand}
              </span>
            </p>
            <p className="mt-2 text-[13px] leading-snug text-white/85">
              {t.inventory.fefoNote}
            </p>
          </div>
        </div>
      </section>

      <div className="mb-4 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        {summary.map(({ status, count, sub }) => (
          <Link
            key={status}
            href={`/inventory?status=${status}`}
            aria-label={statusLabel[status]}
            className="block rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700"
          >
            <Card className={`${PREMIUM_CARD} h-full transition hover:shadow-[0_16px_34px_-16px_rgb(10_43_67/0.45)]`}>
              <CardContent className="p-3.5 sm:p-4">
                <p className="flex items-center gap-2.5 text-[1.65rem] font-bold leading-none tabular-nums tracking-tight">
                  {(() => {
                    const StatusIcon = STATUS_ICON[status];
                    return (
                      <span
                        className={`flex size-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br text-white shadow-lg ${TILE_CLASS[status]}`}
                      >
                        <StatusIcon className="size-5" aria-hidden="true" />
                      </span>
                    );
                  })()}
                  {count}
                </p>
              <p className="mt-2.5">
                <span
                  className={`inline-block max-w-full truncate rounded-full px-2 py-0.5 text-xs font-semibold ${PILL_CLASS[status]}`}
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
        <p className="mb-4 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm text-muted-foreground">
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

      <InventoryBatchList
        batches={visibleBatches}
        initialFilter={initialFilter}
      />
    </div>
  );
}
