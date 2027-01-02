import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { BackLink } from "@/components/layout/back-link";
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
import { formatPhoneDisplay } from "@/lib/phone-display";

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
          <CardContent className="p-4 text-sm leading-relaxed text-muted-foreground">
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

  const detail = (label: string, value: string, wide = false) => (
    <div
      className={`flex min-w-0 flex-col gap-0.5 rounded-xl bg-muted/40 p-3 ${wide ? "col-span-2" : ""}`}
    >
      <dt className="truncate text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </dt>
      <dd className="min-w-0 break-words text-sm font-medium">{value}</dd>
    </div>
  );

  return (
    <div>
      <PageHeader
        title={row.patient_name}
        description={`${formatDateBD(row.appointment_at, locale)} · ${formatTimeBD(row.appointment_at, locale)}`}
        actions={
          <BackLink
            href="/appointments"
            label={a.backToAppointments}
            className="mb-0"
          />
        }
      />

      <div className="flex min-w-0 flex-col gap-4">
        <Card>
          <CardContent className="flex flex-col gap-3.5 p-4">
            <div>
              <AppointmentStatusBadge
                status={row.status}
                overdue={overdue}
                labels={a}
              />
            </div>
            <dl className="grid grid-cols-2 gap-2.5">
              {detail(a.patient, row.patient_name)}
              {detail(
                a.when,
                `${formatDateBD(row.appointment_at, locale)} · ${formatTimeBD(row.appointment_at, locale)}`,
              )}
              {detail(a.phone, row.patient_phone ? formatPhoneDisplay(row.patient_phone) : "—")}
              {detail(a.doctor, row.doctor_name ?? "—")}
              {row.note ? detail(a.note, row.note, true) : null}
            </dl>
          </CardContent>
        </Card>

        <div className="sticky bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-20 flex flex-col gap-2 rounded-2xl border bg-card/95 p-2.5 shadow-lg backdrop-blur">
          {whatsappUrl ? (
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[#25D366] px-3 text-sm font-medium text-white shadow-sm transition hover:brightness-110"
            >
              <WhatsappIcon className="size-4 shrink-0" /> {a.whatsappReminder}
            </a>
          ) : null}
          <AppointmentStatusActions appointmentId={row.id} status={row.status} />
        </div>

        <Card>
          <CardContent className="p-4">
            <h2 className="mb-3 text-[15px] font-semibold">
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
