import { notFound } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { BackLink } from "@/components/layout/back-link";
import { AdjustmentForm } from "@/components/inventory/adjustment-form";
import { BatchPriceForm } from "@/components/inventory/batch-price-form";
import { formatBDT } from "@/lib/money";
import { formatDateBD, formatDateTimeBD } from "@/lib/dates";
import { medicineDisplayName } from "@/lib/search";
import {
  movementReasonLabel,
  type AdjustmentReasonLabels,
} from "@/lib/inventory/adjustment-reasons";
import { getServerDictionary, getServerLocale } from "@/lib/i18n/server";
import { formatBDTCompact } from "@/lib/money";
import { formatMonthYearBD, todayDhakaISO } from "@/lib/dates";
import { piecesPerStrip, stripPrice } from "@/lib/strip-pricing";
import { shortBatchNo } from "@/lib/medicine-labels";
import {
  getBatch,
  listMovementsForBatch,
} from "@/lib/server/inventory";
import {
  getActiveMembershipForUser,
  getCurrentRole,
} from "@/lib/server/membership";
import { canPerformForOrg } from "@/lib/server/module-access";

/**
 * Batch detail (Phase 3): the batch, its full movement history, and
 * the manual adjustment form. Stock is never edited silently — every
 * change is a ledger entry shown here. Owner / Manager only for
 * adjustments.
 */
const MOVEMENT_LABEL: Record<string, string> = {
  PURCHASE: "Purchase",
  SALE: "Sale",
  SALE_RETURN: "Sale return",
  PURCHASE_RETURN: "Purchase return",
  ADJUSTMENT_IN: "Adjustment in",
  ADJUSTMENT_OUT: "Adjustment out",
  DAMAGE: "Damage",
  EXPIRED: "Expired",
  BRANCH_TRANSFER: "Branch transfer",
};

export default async function BatchDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const batch = await getBatch(id);
  if (!batch) notFound();
  const t = await getServerDictionary();
  const locale = await getServerLocale();
  const movements = await listMovementsForBatch(id);
  const [role, membership] = await Promise.all([
    getCurrentRole(),
    getActiveMembershipForUser(),
  ]);
  const canManage = membership
    ? await canPerformForOrg(membership.organization_id, role, "inventory.manage")
    : false;
  // Cost visibility (Feature 8): the purchase price row below is
  // Owner-only; everyone else sees selling price and stock only.
  const canViewCost = membership
    ? await canPerformForOrg(membership.organization_id, role, "cost.view")
    : false;
  // Reason labels for the movement history (migration 0043): the
  // reason is shown next to each adjustment, so the owner sees WHY
  // stock changed. Adjustments made before reasons existed have no
  // reason stored and show as "Not recorded".
  const reasonLabels: AdjustmentReasonLabels = {
    damage: t.inventory.adjustmentReasonDamage,
    theft: t.inventory.adjustmentReasonTheft,
    expiry: t.inventory.adjustmentReasonExpiry,
    count_correction: t.inventory.adjustmentReasonCountCorrection,
    other: t.inventory.adjustmentReasonOther,
  };

  return (
    <div>
      <BackLink href="/inventory" label={t.inventory.backToInventory} />
      <PageHeader
        title={`${t.dashboard.batch} ${shortBatchNo(batch.batch_no) ?? batch.batch_no}`}
        description={`${medicineDisplayName(batch.medicines.brand_name, batch.medicines.strength)} — ${t.inventory.expiresOn.replace("{date}", formatDateBD(batch.expiry_date))}`}
      />

      {(() => {
        const pieces = piecesPerStrip(batch.medicines.pack_size);
        const daysLeft = Math.round(
          (Date.parse(batch.expiry_date) - Date.parse(todayDhakaISO())) /
            86_400_000,
        );
        const stats = [
          {
            label: t.inventory.stockOnHand,
            value: String(batch.quantity_on_hand),
          },
          {
            label: t.inventory.sellingPrice,
            value: pieces
              ? `${formatBDTCompact(stripPrice(Number(batch.selling_price), pieces), locale)}/${t.pos.strip}`
              : formatBDTCompact(Number(batch.selling_price), locale),
          },
          {
            label: t.inventory.expiryDate,
            value: formatMonthYearBD(batch.expiry_date, locale),
            warn: daysLeft <= 30,
          },
          ...(canViewCost
            ? [
                {
                  label: t.inventory.purchasePrice,
                  value: formatBDT(batch.purchase_price),
                },
              ]
            : []),
        ];
        return (
          <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {stats.map((stat) => (
              <Card key={stat.label}>
                <CardContent className="p-3 sm:p-4">
                  <p className="truncate text-xs text-muted-foreground">
                    {stat.label}
                  </p>
                  <p
                    className={`mt-1 truncate text-lg font-bold ${"warn" in stat && stat.warn ? "text-red-700 dark:text-red-400" : ""}`}
                  >
                    {stat.value}
                  </p>
                </CardContent>
              </Card>
            ))}
          </div>
        );
      })()}

      <div className="mb-6 grid gap-4 sm:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>{t.inventory.batchDetails}</CardTitle>
          </CardHeader>
          <CardContent className="text-sm leading-relaxed">
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2">
              {canViewCost ? (
                <>
                  <dt className="text-muted-foreground">{t.inventory.purchasePrice}</dt>
                  <dd>{formatBDT(batch.purchase_price)}</dd>
                </>
              ) : null}
              <dt className="text-muted-foreground">{t.inventory.sellingPrice}</dt>
              <dd>{formatBDT(batch.selling_price)}</dd>
              <dt className="text-muted-foreground">{t.inventory.stockOnHand}</dt>
              <dd className="font-medium">{batch.quantity_on_hand}</dd>
            </dl>
            {canManage ? (
              <div className="mt-4 border-t pt-4">
                <BatchPriceForm
                  batchId={batch.id}
                  currentPrice={Number(batch.selling_price)}
                  packSize={batch.medicines.pack_size}
                />
              </div>
            ) : null}
          </CardContent>
        </Card>
        {canManage ? (
          <Card>
            <CardHeader>
              <CardTitle>{t.inventory.adjustStock}</CardTitle>
            </CardHeader>
            <CardContent>
              <AdjustmentForm batchId={batch.id} />
            </CardContent>
          </Card>
        ) : null}
      </div>

      <h2 className="mb-3 text-lg font-semibold">{t.inventory.stockMovements}</h2>
      {movements.length === 0 ? (
        <Card>
          <CardContent className="pt-6 text-sm leading-relaxed text-muted-foreground">
            {t.inventory.noMovements}
          </CardContent>
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <ul className="divide-y">
            {movements.map((movement) => (
              <li
                key={movement.id}
                className="flex items-center gap-3 px-3 py-2.5"
              >
                <span
                  className={`flex size-9 shrink-0 items-center justify-center rounded-lg text-sm font-bold ${
                    movement.qty_change > 0
                      ? "bg-brand-50 text-brand-700 dark:bg-brand-950"
                      : "bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300"
                  }`}
                >
                  {movement.qty_change > 0
                    ? `+${movement.qty_change}`
                    : movement.qty_change}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold leading-tight">
                    {MOVEMENT_LABEL[movement.type] ?? movement.type}
                    {" · "}
                    {movementReasonLabel(
                      movement,
                      reasonLabels,
                      t.inventory.reasonNotRecorded,
                    )}
                  </span>
                  <span className="block truncate text-xs leading-tight text-muted-foreground">
                    {formatDateTimeBD(movement.created_at)}
                    {movement.note ? ` · ${movement.note}` : ""}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
