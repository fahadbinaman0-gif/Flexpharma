import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { AppointmentStatusBadge } from "@/components/appointments/appointment-status-badge";
import { AppointmentStatusActions } from "@/components/appointments/appointment-status-actions";
import { AppointmentForm } from "@/components/appointments/appointment-form";
import { WhatsappIcon } from "@/components/icons/whatsapp-icon";
import { getAppointment } from "@/lib/server/appointments";
import { getActiveMembershipForUser } from "@/lib/server/membership";
import {
  buildAppointmentWhatsAppUrl,
  isOverdueAppointment,
  isoToDhakaWallTime,
} from "@/lib/appointments";
import { formatDateBD, formatTimeBD } from "@/lib/dates";
import { getServerDictionary, getServerLocale } from "@/lib/i18n/server";

/**
 * One appointment: details, status actions (done / did-not-come /
 * cancel / reopen), the WhatsApp reminder while scheduled, and
 * the edit form for rescheduling or fixing details. No delete —
 * cancelling is a status and the record stays in Past.
 */
export default async function AppointmentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await connection();
  const { id } = await params;
  const t = await getServerDictionary();
  const locale = await getServerLocale();
  const a = t.appointments;
  const [{ available, row }, membership] = await Promise.all([
    getAppointment(id),
    getActiveMembershipForUser(),
  ]);

  if (!available) {
    return (
      <div>
        <PageHeader title={a.title} description={a.description} />
        <Card>
          <CardContent className="pt-6 text-sm leading-relaxed text-muted-foreground">
            {a.notSetUp}
          </CardContent>
        </Card>
      </div>
    );
  }
  if (!row) notFound();

  const pharmacyName = membership?.organizations?.name ?? "";
  const overdue = isOverdueAppointment(
    { id: row.id, appointmentAt: row.appointment_at, status: row.status },
    new Date(),
  );
  const whatsappUrl =
    row.status === "scheduled"
      ? buildAppointmentWhatsAppUrl({
          template: a.whatsappMessage,
          patientName: row.patient_name,
          pharmacyName,
          dateText: formatDateBD(row.appointment_at, locale),
          timeText: formatTimeBD(row.appointment_at, locale),
          patientPhone: row.patient_phone,
        })
      : null;

  const detail = (label: string, value: string) => (
    <div className="flex min-w-0 flex-col gap-0.5">
      <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </dt>
      <dd className="min-w-0 text-sm">{value}</dd>
    </div>
  );

  return (
    <div>
      <PageHeader
        title={row.patient_name}
        description={`${formatDateBD(row.appointment_at, locale)} · ${formatTimeBD(row.appointment_at, locale)}`}
        actions={
          <Button variant="secondary" asChild>
            <Link href="/appointments">{a.backToAppointments}</Link>
          </Button>
        }
      />

      <div className="flex flex-col gap-6">
        <Card>
          <CardContent className="flex flex-col gap-4 pt-6">
            <div>
              <AppointmentStatusBadge
                status={row.status}
                overdue={overdue}
                labels={a}
              />
            </div>
            <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {detail(a.patient, row.patient_name)}
              {detail(
                a.when,
                `${formatDateBD(row.appointment_at, locale)} · ${formatTimeBD(row.appointment_at, locale)}`,
              )}
              {detail(a.phone, row.patient_phone ?? "—")}
              {detail(a.doctor, row.doctor_name ?? "—")}
              {row.note ? detail(a.note, row.note) : null}
            </dl>
            {whatsappUrl ? (
              <div>
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-10 items-center gap-2 rounded-md bg-[#25D366] px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:brightness-110"
                >
                  <WhatsappIcon className="size-5" /> {a.whatsappReminder}
                </a>
              </div>
            ) : null}
            <AppointmentStatusActions appointmentId={row.id} status={row.status} />
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            <h2 className="mb-4 text-lg font-semibold tracking-tight">
              {a.editAppointment}
            </h2>
            <AppointmentForm
              appointmentId={row.id}
              defaultValues={{
                patientName: row.patient_name,
                patientPhone: row.patient_phone ?? "",
                doctorName: row.doctor_name ?? "",
                note: row.note ?? "",
                appointmentAt: isoToDhakaWallTime(row.appointment_at) ?? "",
              }}
            />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
