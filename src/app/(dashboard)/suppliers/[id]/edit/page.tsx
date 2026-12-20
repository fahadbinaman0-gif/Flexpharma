import { notFound } from "next/navigation";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { BackLink } from "@/components/layout/back-link";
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
          <BackLink
            href={`/suppliers/${supplier.id}`}
            label={t.purchases.backToSupplier}
            className="mb-0"
          />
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
