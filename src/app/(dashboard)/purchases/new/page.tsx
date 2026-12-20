import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { BackLink } from "@/components/layout/back-link";
import { PurchaseForm } from "@/components/purchases/purchase-form";
import { listSuppliers } from "@/lib/server/purchases";
import { listBranches, listMedicines } from "@/lib/server/inventory";
import { parseRestockDraftItems } from "@/lib/validation/purchases";
import { getServerDictionary } from "@/lib/i18n/server";

/**
 * New purchase (Phase 4). Creates a DRAFT — no stock changes until
 * the purchase is confirmed on its own page.
 *
 * The restock planner links here with ?supplier=<id>&items=<json>:
 * the supplier and the chosen lines are pre-filled, but the batch
 * number and expiry date are always left for the owner to fill in —
 * the planner never invents a batch. Anything in the URL that fails
 * validation, names a supplier outside this pharmacy, or names a
 * medicine the pharmacy does not have is dropped.
 */
export default async function NewPurchasePage({
  searchParams,
}: {
  searchParams?: Promise<{ supplier?: string; items?: string }>;
}) {
  const params = (await searchParams) ?? {};
  const [suppliers, branches, medicines] = await Promise.all([
    listSuppliers(),
    listBranches(),
    listMedicines(),
  ]);
  const t = await getServerDictionary();
  const medicineIds = new Set(medicines.map((m) => m.id));
  const initialSupplierId = suppliers.some((s) => s.id === params.supplier)
    ? params.supplier
    : undefined;
  const initialItems = parseRestockDraftItems(params.items).filter((item) =>
    medicineIds.has(item.medicineId),
  );

  return (
    <div>
      <PageHeader
        title={t.purchases.addPurchase}
        description={t.purchases.addPurchaseDesc}
        actions={
          <BackLink
            href="/purchases"
            label={t.purchases.backToPurchases}
            className="mb-0"
          />
        }
      />
      <Card>
        <CardContent className="pt-6">
          {suppliers.length === 0 ? (
            <p className="text-sm leading-relaxed text-muted-foreground">
              Add a supplier first, then come back to record a purchase.{" "}
              <Link href="/suppliers/new" className="font-medium text-brand-700 hover:underline">
                Add supplier
              </Link>
            </p>
          ) : medicines.length === 0 ? (
            <p className="text-sm leading-relaxed text-muted-foreground">
              Add a medicine to the catalogue first, then come back to record
              a purchase.{" "}
              <Link href="/medicines/new" className="font-medium text-brand-700 hover:underline">
                Add medicine
              </Link>
            </p>
          ) : (
            <PurchaseForm
              suppliers={suppliers}
              branches={branches}
              medicines={medicines}
              initialSupplierId={initialSupplierId}
              initialItems={initialItems.length > 0 ? initialItems : undefined}
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
