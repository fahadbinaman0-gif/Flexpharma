import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { SupplierForm } from "@/components/purchases/supplier-form";
import { getServerDictionary } from "@/lib/i18n/server";

/** Add a supplier (Phase 4). Owner / Manager only — enforced by the action. */
export default async function NewSupplierPage() {
  const t = await getServerDictionary();
  return (
    <div>
      <PageHeader
        title={t.purchases.addSupplier}
        description={t.purchases.addSupplierDesc}
        actions={
          <Button variant="secondary" asChild>
            <Link href="/suppliers">Back to suppliers</Link>
          </Button>
        }
      />
      <Card>
        <CardContent className="pt-6">
          <SupplierForm />
        </CardContent>
      </Card>
    </div>
  );
}
