import Link from "next/link";
import { notFound } from "next/navigation";
import { Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { BackLink } from "@/components/layout/back-link";
import { getServerDictionary } from "@/lib/i18n/server";
import { medicineDisplayName } from "@/lib/search";
import { BatchForm } from "@/components/inventory/batch-form";
import { formatBDT } from "@/lib/money";
import { formatDateBD } from "@/lib/dates";
import {
  getMedicine,
  listBatches,
  listBranches,
} from "@/lib/server/inventory";
import { deactivateMedicineFormAction } from "@/lib/server/inventory-actions";
import { getActiveMembershipForUser, getCurrentRole } from "@/lib/server/membership";
import { canPerform } from "@/lib/server/permissions";
import { canPerformForOrg } from "@/lib/server/module-access";

/**
 * Medicine detail (Phase 3): the medicine, its batches with stock,
 * and the add-batch form. Owner / Manager only for editing, adding
 * batches and deactivating — enforced by the server actions too.
 */
export default async function MedicineDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const medicine = await getMedicine(id);
  if (!medicine) notFound();
  const batches = (await listBatches()).filter((b) => b.medicine_id === id);
  const branches = await listBranches();
  const role = await getCurrentRole();
  const membership = await getActiveMembershipForUser();
  const canManage = membership
    ? await canPerformForOrg(
        membership.organization_id,
        role,
        "medicines.manage",
      )
    : false;
  // Cost visibility (Feature 8): the batch Purchase column below
  // is Owner-only; everyone else sees expiry, selling price and
  // stock only.
  const canViewCost = canPerform(role, "cost.view");
  const totalStock = batches.reduce((sum, b) => sum + b.quantity_on_hand, 0);
  const t = await getServerDictionary();

  return (
    <div>
      <BackLink href="/medicines" label={t.inventory.backToMedicines} />
      <PageHeader
        title={medicineDisplayName(medicine.brand_name, medicine.strength)}
        description={[medicine.generic_name, medicine.dosage_form]
          .filter(Boolean)
          .join(" · ")}
        actions={
          canManage ? (
            <Button asChild variant="secondary">
              <Link href={`/medicines/${medicine.id}/edit`}>
                <Pencil className="size-4" aria-hidden="true" /> Edit
              </Link>
            </Button>
          ) : undefined
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Details</CardTitle>
          </CardHeader>
          <CardContent className="text-sm leading-relaxed">
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2">
              <dt className="text-muted-foreground">Manufacturer</dt>
              <dd>{medicine.manufacturer ?? "—"}</dd>
              <dt className="text-muted-foreground">Barcode</dt>
              <dd>{medicine.barcode ?? "—"}</dd>
              <dt className="text-muted-foreground">Pack size</dt>
              <dd>{medicine.pack_size ?? "—"}</dd>
              <dt className="text-muted-foreground">Unit</dt>
              <dd>{medicine.unit ?? "—"}</dd>
              <dt className="text-muted-foreground">Total stock</dt>
              <dd className="font-medium">{totalStock}</dd>
            </dl>
          </CardContent>
        </Card>
        {canManage ? (
          <Card>
            <CardHeader>
              <CardTitle>Add batch</CardTitle>
            </CardHeader>
            <CardContent>
              <BatchForm
                medicines={[medicine]}
                branches={branches}
                preselectedMedicineId={medicine.id}
              />
            </CardContent>
          </Card>
        ) : null}
      </div>

      <h2 className="mb-3 text-lg font-semibold">Batches</h2>
      {batches.length === 0 ? (
        <Card>
          <CardContent className="pt-6 text-sm leading-relaxed text-muted-foreground">
            No batches yet. Add a batch to start tracking stock.
          </CardContent>
        </Card>
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b text-muted-foreground">
                  <th scope="col" className="px-4 py-3 font-medium">
                    Batch
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Expiry
                  </th>
                  {canViewCost ? (
                    <th scope="col" className="px-4 py-3 font-medium">
                      Purchase
                    </th>
                  ) : null}
                  <th scope="col" className="px-4 py-3 font-medium">
                    Selling
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Stock
                  </th>
                </tr>
              </thead>
              <tbody>
                {batches.map((batch) => (
                  <tr key={batch.id} className="border-b last:border-0">
                    <td className="px-4 py-3">
                      <Link
                        href={`/inventory/${batch.id}`}
                        className="font-medium text-brand-700 hover:underline"
                      >
                        {batch.batch_no}
                      </Link>
                    </td>
                    <td className="px-4 py-3">{formatDateBD(batch.expiry_date)}</td>
                    {canViewCost ? (
                      <td className="px-4 py-3">{formatBDT(batch.purchase_price)}</td>
                    ) : null}
                    <td className="px-4 py-3">{formatBDT(batch.selling_price)}</td>
                    <td className="px-4 py-3">{batch.quantity_on_hand}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {canManage ? (
        <form
          action={deactivateMedicineFormAction.bind(null, medicine.id)}
          className="mt-6"
        >
          <Button type="submit" variant="outline">
            Deactivate medicine
          </Button>
        </form>
      ) : null}
    </div>
  );
}
