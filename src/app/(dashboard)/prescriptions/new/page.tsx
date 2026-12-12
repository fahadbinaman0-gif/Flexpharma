import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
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
          <Button variant="secondary" asChild>
            <Link href="/prescriptions">{p.backToPrescriptions}</Link>
          </Button>
        }
      />
      <Card>
        <CardContent className="pt-6">
          <PrescriptionForm />
        </CardContent>
      </Card>
    </div>
  );
}
