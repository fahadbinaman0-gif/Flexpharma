import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { AppointmentForm } from "@/components/appointments/appointment-form";
import { getServerDictionary } from "@/lib/i18n/server";

/**
 * Add an appointment: patient name + date/time, phone optional.
 * Access follows the Owner's module switch (layout gate + server
 * action check).
 */
export default async function NewAppointmentPage() {
  const t = await getServerDictionary();
  const a = t.appointments;
  return (
    <div>
      <PageHeader
        title={a.addAppointment}
        description={a.addDesc}
        actions={
          <Button variant="secondary" asChild>
            <Link href="/appointments">{a.backToAppointments}</Link>
          </Button>
        }
      />
      <Card>
        <CardContent className="pt-6">
          <AppointmentForm />
        </CardContent>
      </Card>
    </div>
  );
}
