import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { PurchaseForm } from "@/components/purchases/purchase-form";
import { listSuppliers } from "@/lib/server/purchases";
import { listBranches, listMedicines } from "@/lib/server/inventory";
import { getServerDictionary } from "@/lib/i18n/server";

/**
 * New purchase (Phase 4). Creates a DRAFT — no stock changes until
 * the purchase is confirmed on its own page.
 */
export default async function NewPurchasePage() {
  const [suppliers, branches, medicines] = await Promise.all([
    listSuppliers(),
    listBranches(),
    listMedicines(),
  ]);
  const t = await getServerDictionary();

  return (
    <div>
      <PageHeader
        title={t.purchases.addPurchase}
        description={t.purchases.addPurchaseDesc}
        actions={
          <Button variant="secondary" asChild>
            <Link href="/purchases">Back to purchases</Link>
          </Button>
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
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
