import { redirect } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { MedicineForm } from "@/components/inventory/medicine-form";
import { AuthError, requirePermission } from "@/lib/server/membership";

/** Add a medicine (Phase 3) — Owner / Manager only. */
export default async function NewMedicinePage() {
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

  return (
    <div>
      <PageHeader
        title="Add medicine"
        description="Enter the medicine exactly as it is sold. Nothing is invented here."
      />
      <Card className="max-w-2xl">
        <CardHeader>
          <CardTitle>Medicine details</CardTitle>
        </CardHeader>
        <CardContent>
          <MedicineForm />
        </CardContent>
      </Card>
    </div>
  );
}
