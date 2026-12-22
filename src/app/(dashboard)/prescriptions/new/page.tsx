import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { BackLink } from "@/components/layout/back-link";
import { PrescriptionForm } from "@/components/prescriptions/prescription-form";
import { getServerDictionary } from "@/lib/i18n/server";

/**
 * Add a prescription: photo + a few fields. Access follows the
 * Owner's module switch (layout gate + server action check).
 */
export default async function NewPrescriptionPage() {
  const t = await getServerDictionary();
  const p = t.prescriptions;
  return (
    <div>
      <PageHeader
        title={p.addPrescription}
        description={p.addDesc}
        actions={
          <BackLink
            href="/prescriptions"
            label={p.backToPrescriptions}
            className="mb-0"
          />
        }
      />
      <Card>
        <CardContent className="p-4 sm:p-5">
          <PrescriptionForm />
        </CardContent>
      </Card>
    </div>
  );
}
