import { notFound, redirect } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { BackLink } from "@/components/layout/back-link";
import { MedicineForm } from "@/components/inventory/medicine-form";
import { PREMIUM_CARD } from "@/components/inventory/premium-styles";
import { getMedicine } from "@/lib/server/inventory";
import { AuthError, requirePermission } from "@/lib/server/membership";
import { getServerDictionary } from "@/lib/i18n/server";

/** Edit a medicine (Phase 3) — Owner / Manager only. */
export default async function EditMedicinePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  try {
    await requirePermission("medicines.manage");
  } catch (error) {
    if (error instanceof AuthError) {
      if (error.code === "unauthenticated") redirect("/login");
      if (error.code === "no-membership") redirect("/create-pharmacy");
      redirect("/medicines");
    }
    throw error;
  }
  const medicine = await getMedicine(id);
  if (!medicine) notFound();
  const t = await getServerDictionary();

  return (
    <div>
      <BackLink
        href={`/medicines/${medicine.id}`}
        label={t.inventory.backToMedicine}
      />
      <PageHeader
        title={t.inventory.editMedicine}
        description={medicine.brand_name}
      />
      <Card className={`${PREMIUM_CARD} max-w-2xl`}>
        <CardHeader className="px-4 pb-2 pt-4 sm:px-5">
          <CardTitle>Medicine details</CardTitle>
        </CardHeader>
        <CardContent className="px-4 pb-5 pt-2 sm:px-5">
          <MedicineForm
            medicineId={medicine.id}
            defaultValues={{
              brandName: medicine.brand_name,
              genericName: medicine.generic_name ?? "",
              strength: medicine.strength ?? "",
              dosageForm: medicine.dosage_form ?? "",
              manufacturer: medicine.manufacturer ?? "",
              barcode: medicine.barcode ?? "",
              packSize: medicine.pack_size ?? "",
              unit: medicine.unit ?? "",
              minStock: medicine.min_stock ?? 10,
            }}
          />
        </CardContent>
      </Card>
    </div>
  );
}
