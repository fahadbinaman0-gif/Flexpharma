import Link from "next/link";
import { connection } from "next/server";
import { Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/layout/page-header";
import { AppointmentStatusBadge } from "@/components/appointments/appointment-status-badge";
import { AppointmentStatusActions } from "@/components/appointments/appointment-status-actions";
import { WhatsappIcon } from "@/components/icons/whatsapp-icon";
import { listAppointments } from "@/lib/server/appointments";
import { getActiveMembershipForUser } from "@/lib/server/membership";
import {
  buildAppointmentWhatsAppUrl,
  groupAppointments,
  isOverdueAppointment,
} from "@/lib/appointments";
import { formatDateBD, formatTimeBD, todayDhakaISO } from "@/lib/dates";
import { getServerDictionary, getServerLocale } from "@/lib/i18n/server";
import type { Dictionary } from "@/lib/i18n/dictionary";
import type { AppointmentRow } from "@/lib/supabase/database.types";

/**
 * Appointments list — Today (overdue open appointments first, then
 * today's by time), Upcoming, and Past (done / cancelled /
 * did-not-come), grouped by Dhaka calendar day. Each scheduled
 * appointment with a valid mobile gets a one-tap WhatsApp
 * reminder; status buttons act in place. Access follows the
 * Owner's module switch: the dashboard layout refuses direct
 * visits when it is off, and the server reads re-check it. Before
 * migration 0047 is applied the table is missing and the page
 * shows a clear "not set up yet" state instead of crashing.
 */
export default async function AppointmentsPage({
  searchParams,
}: {
  searchParams?: Promise<{ q?: string }>;
}) {
  await connection();
  const params = (await searchParams) ?? {};
  const q = (params.q ?? "").trim();
  const t = await getServerDictionary();
  const locale = await getServerLocale();
  const a = t.appointments;
  const now = new Date();
  const [{ available, rows }, membership] = await Promise.all([
    listAppointments(q || undefined),
    getActiveMembershipForUser(),
  ]);
  const pharmacyName = membership?.organizations?.name ?? "";
  const groups = groupAppointments(
    rows.map((row) => ({
      ...row,
      appointmentAt: row.appointment_at,
    })),
    todayDhakaISO(),
    now,
  );

  const section = (
    title: string,
    items: typeof groups.today,
  ) =>
    items.length > 0 ? (
      <section aria-label={title}>
        <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
        <div className="mt-3 flex flex-col gap-3">
          {items.map((row) => (
            <AppointmentCard
              key={row.id}
              row={row}
              labels={a}
              locale={locale}
              overdue={isOverdueAppointment(
                { id: row.id, appointmentAt: row.appointment_at, status: row.status },
                now,
              )}
              whatsappUrl={
                row.status === "scheduled"
                  ? buildAppointmentWhatsAppUrl({
                      template: a.whatsappMessage,
                      patientName: row.patient_name,
                      pharmacyName,
                      dateText: formatDateBD(row.appointment_at, locale),
                      timeText: formatTimeBD(row.appointment_at, locale),
                      patientPhone: row.patient_phone,
                    })
                  : null
              }
            />
          ))}
        </div>
      </section>
    ) : null;

  return (
    <div>
      <PageHeader
        title={a.title}
        description={a.description}
        actions={
          <Button asChild>
            <Link href="/appointments/new">
              <Plus className="size-4" aria-hidden="true" /> {a.addAppointment}
            </Link>
          </Button>
        }
      />

      {!available ? (
        <Card>
          <CardContent className="pt-6 text-sm leading-relaxed text-muted-foreground">
            {a.notSetUp}
          </CardContent>
        </Card>
      ) : (
        <div className="flex flex-col gap-6">
          <form method="get" className="flex min-w-0 gap-2">
            <Input
              name="q"
              defaultValue={q}
              placeholder={a.searchPlaceholder}
              className="min-w-0 flex-1"
              aria-label={t.common.search}
            />
            <Button type="submit" variant="secondary" className="shrink-0">
              <Search className="size-4" aria-hidden="true" /> {t.common.search}
            </Button>
          </form>

          {rows.length === 0 ? (
            <Card>
              <CardContent className="pt-6 text-sm leading-relaxed text-muted-foreground">
                {q ? a.noSearchResults : a.noAppointments}
              </CardContent>
            </Card>
          ) : (
            <>
              {section(a.today, groups.today)}
              {section(a.upcoming, groups.upcoming)}
              {section(a.past, groups.past)}
            </>
          )}
        </div>
      )}
    </div>
  );
}

function AppointmentCard({
  row,
  labels,
  locale,
  overdue,
  whatsappUrl,
}: {
  row: AppointmentRow;
  labels: Dictionary["appointments"];
  locale: "en" | "bn";
  overdue: boolean;
  whatsappUrl: string | null;
}) {
  return (
    <Card>
      <CardContent className="flex flex-col gap-2 pt-6">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <Link
            href={`/appointments/${row.id}`}
            className="min-w-0 font-medium text-brand-700 hover:underline"
          >
            {row.patient_name}
          </Link>
          <AppointmentStatusBadge
            status={row.status}
            overdue={overdue}
            labels={labels}
          />
        </div>
        <p className="text-sm font-medium">
          {formatDateBD(row.appointment_at, locale)} ·{" "}
          {formatTimeBD(row.appointment_at, locale)}
        </p>
        <p className="text-sm text-muted-foreground">
          {row.patient_phone ?? "—"}
          {row.doctor_name ? ` · ${labels.doctor}: ${row.doctor_name}` : ""}
        </p>
        {row.note ? (
          <p className="text-sm text-muted-foreground">{row.note}</p>
        ) : null}
        <div className="mt-1 flex flex-col gap-2">
          {whatsappUrl ? (
            <div>
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-10 items-center gap-2 rounded-md bg-[#25D366] px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:brightness-110"
              >
                <WhatsappIcon className="size-5" /> {labels.whatsappReminder}
              </a>
            </div>
          ) : null}
          <AppointmentStatusActions appointmentId={row.id} status={row.status} />
        </div>
      </CardContent>
    </Card>
  );
}
