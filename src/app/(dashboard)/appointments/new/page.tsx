import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { BackLink } from "@/components/layout/back-link";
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
          <BackLink
            href="/appointments"
            label={a.backToAppointments}
            className="mb-0"
          />
        }
      />
      <Card>
        <CardContent className="p-4 sm:p-5">
          <AppointmentForm />
        </CardContent>
      </Card>
    </div>
  );
}
