import Link from "next/link";
import { notFound } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { SupplierForm } from "@/components/purchases/supplier-form";
import { getSupplier } from "@/lib/server/purchases";
import { getServerDictionary } from "@/lib/i18n/server";

/** Edit a supplier (Phase 4). Owner / Manager only — enforced by the action. */
export default async function EditSupplierPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supplier = await getSupplier(id);
  if (!supplier) notFound();
  const t = await getServerDictionary();

  return (
    <div>
      <PageHeader
        title={t.purchases.editSupplier}
        description={supplier.name}
        actions={
          <Button variant="secondary" asChild>
            <Link href={`/suppliers/${supplier.id}`}>Back to supplier</Link>
          </Button>
        }
      />
      <Card>
        <CardContent className="pt-6">
          <SupplierForm
            supplierId={supplier.id}
            defaultValues={{
              name: supplier.name,
              phone: supplier.phone ?? "",
              contactPerson: supplier.contact_person ?? "",
              address: supplier.address ?? "",
            }}
          />
        </CardContent>
      </Card>
    </div>
  );
}
