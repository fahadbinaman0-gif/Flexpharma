import Link from "next/link";
import { notFound } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { AdjustmentForm } from "@/components/inventory/adjustment-form";
import { BatchPriceForm } from "@/components/inventory/batch-price-form";
import { formatBDT } from "@/lib/money";
import { formatDateBD, formatDateTimeBD } from "@/lib/dates";
import { medicineDisplayName } from "@/lib/search";
import {
  movementReasonLabel,
  type AdjustmentReasonLabels,
} from "@/lib/inventory/adjustment-reasons";
import { getServerDictionary } from "@/lib/i18n/server";
import {
  getBatch,
  listMovementsForBatch,
} from "@/lib/server/inventory";
import { getCurrentRole } from "@/lib/server/membership";
import { canPerform } from "@/lib/server/permissions";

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
  const movements = await listMovementsForBatch(id);
  const role = await getCurrentRole();
  const canManage = canPerform(role, "inventory.manage");
  // Cost visibility (Feature 8): the purchase price row below is
  // Owner-only; everyone else sees selling price and stock only.
  const canViewCost = canPerform(role, "cost.view");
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
      <PageHeader
        title={`${t.dashboard.batch} ${batch.batch_no}`}
        description={`${medicineDisplayName(batch.medicines.brand_name, batch.medicines.strength)} — ${t.inventory.expiresOn.replace("{date}", formatDateBD(batch.expiry_date))}`}
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Batch details</CardTitle>
          </CardHeader>
          <CardContent className="text-sm leading-relaxed">
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2">
              {canViewCost ? (
                <>
                  <dt className="text-muted-foreground">Purchase price</dt>
                  <dd>{formatBDT(batch.purchase_price)}</dd>
                </>
              ) : null}
              <dt className="text-muted-foreground">Selling price</dt>
              <dd>{formatBDT(batch.selling_price)}</dd>
              <dt className="text-muted-foreground">Stock on hand</dt>
              <dd className="font-medium">{batch.quantity_on_hand}</dd>
            </dl>
            {canManage ? (
              <div className="mt-4 border-t pt-4">
                <BatchPriceForm
                  batchId={batch.id}
                  currentPrice={Number(batch.selling_price)}
                />
              </div>
            ) : null}
          </CardContent>
        </Card>
        {canManage ? (
          <Card>
            <CardHeader>
              <CardTitle>Adjust stock</CardTitle>
            </CardHeader>
            <CardContent>
              <AdjustmentForm batchId={batch.id} />
            </CardContent>
          </Card>
        ) : null}
      </div>

      <h2 className="mb-3 text-lg font-semibold">Stock movements</h2>
      {movements.length === 0 ? (
        <Card>
          <CardContent className="pt-6 text-sm leading-relaxed text-muted-foreground">
            No movements yet for this batch.
          </CardContent>
        </Card>
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b text-muted-foreground">
                  <th scope="col" className="px-4 py-3 font-medium">
                    When
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Type
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    {t.inventory.adjustmentReason}
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Change
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Note
                  </th>
                </tr>
              </thead>
              <tbody>
                {movements.map((movement) => (
                  <tr key={movement.id} className="border-b last:border-0">
                    <td className="px-4 py-3">
                      {formatDateTimeBD(movement.created_at)}
                    </td>
                    <td className="px-4 py-3">
                      {MOVEMENT_LABEL[movement.type] ?? movement.type}
                    </td>
                    <td className="px-4 py-3">
                      {movementReasonLabel(
                        movement,
                        reasonLabels,
                        t.inventory.reasonNotRecorded,
                      )}
                    </td>
                    <td
                      className={`px-4 py-3 font-medium ${
                        movement.qty_change > 0
                          ? "text-brand-700"
                          : "text-red-700 dark:text-red-400"
                      }`}
                    >
                      {movement.qty_change > 0 ? `+${movement.qty_change}` : movement.qty_change}
                    </td>
                    <td className="px-4 py-3">{movement.note ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
      <p className="mt-4">
        <Link href="/inventory" className="text-sm text-brand-700 hover:underline">
          ← Back to inventory
        </Link>
      </p>
    </div>
  );
}
