import { redirect } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { BackLink } from "@/components/layout/back-link";
import { MedicineForm } from "@/components/inventory/medicine-form";
import { PREMIUM_CARD } from "@/components/inventory/premium-styles";
import { AuthError, requirePermission } from "@/lib/server/membership";
import { getServerDictionary } from "@/lib/i18n/server";
import { isPlausibleBarcode, normalizeBarcode } from "@/lib/barcode";

/** Add a medicine (Phase 3) — Owner / Manager only. */
export default async function NewMedicinePage({
  searchParams,
}: {
  searchParams?: Promise<{ barcode?: string }>;
}) {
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
  const t = await getServerDictionary();
  // From the POS "barcode not linked yet" dialog (2026-12-12):
  // the scanned box barcode arrives prefilled, so adding the
  // medicine links it in the same step. Only a plausible barcode
  // is accepted from the URL — anything else starts blank.
  const params = (await searchParams) ?? {};
  const scanned = normalizeBarcode(params.barcode ?? "");
  const barcode = isPlausibleBarcode(scanned) ? scanned : "";

  return (
    <div>
      <BackLink href="/medicines" label={t.inventory.backToMedicines} />
      <PageHeader
        title={t.inventory.addMedicine}
        description={t.inventory.addMedicineDesc}
      />
      <Card className={`${PREMIUM_CARD} max-w-2xl`}>
        <CardHeader className="px-4 pb-2 pt-4 sm:px-5">
          <CardTitle>Medicine details</CardTitle>
        </CardHeader>
        <CardContent className="px-4 pb-5 pt-2 sm:px-5">
          <MedicineForm
            defaultValues={barcode ? { barcode } : undefined}
          />
        </CardContent>
      </Card>
    </div>
  );
}
