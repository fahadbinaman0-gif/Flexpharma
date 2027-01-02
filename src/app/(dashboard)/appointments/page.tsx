import Link from "next/link";
import { connection } from "next/server";
import { ChevronRight, Plus, Search } from "lucide-react";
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
import { formatPhoneDisplay } from "@/lib/phone-display";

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
        <h2 className="flex items-center gap-2 text-[15px] font-semibold">
          {title}
          <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium tabular-nums text-muted-foreground">
            {items.length}
          </span>
        </h2>
        <div className="mt-2.5 flex flex-col gap-2.5">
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
          <CardContent className="p-4 text-sm leading-relaxed text-muted-foreground">
            {a.notSetUp}
          </CardContent>
        </Card>
      ) : (
        <div className="flex min-w-0 flex-col gap-4">
          <form method="get" className="flex min-w-0 gap-2">
            <span className="relative min-w-0 flex-1">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                name="q"
                defaultValue={q}
                placeholder={a.searchPlaceholder}
                className="h-11 min-w-0 rounded-xl pl-9"
                aria-label={t.common.search}
              />
            </span>
            <Button type="submit" variant="secondary" className="h-11 shrink-0">
              {t.common.search}
            </Button>
          </form>

          <div className="grid grid-cols-3 gap-2.5">
            {(
              [
                [a.today, groups.today.length],
                [a.upcoming, groups.upcoming.length],
                [a.past, groups.past.length],
              ] as const
            ).map(([label, count]) => (
              <Card key={label}>
                <CardContent className="p-3.5">
                  <p className="truncate text-xs text-muted-foreground">{label}</p>
                  <p className="mt-0.5 text-xl font-bold tabular-nums">{count}</p>
                </CardContent>
              </Card>
            ))}
          </div>

          {rows.length === 0 ? (
            <Card>
              <CardContent className="p-4 text-sm leading-relaxed text-muted-foreground">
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
    <Card className="min-w-0">
      <CardContent className="p-3.5">
        <div className="flex min-w-0 items-center gap-3">
          <span
            aria-hidden="true"
            className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-[15px] font-bold text-brand-700 dark:bg-brand-950/60 dark:text-brand-300"
          >
            {row.patient_name.trim().charAt(0).toUpperCase() || "—"}
          </span>
          <span className="min-w-0 flex-1">
            <Link
              href={`/appointments/${row.id}`}
              className="block truncate text-[15px] font-semibold hover:underline"
            >
              {row.patient_name}
            </Link>
            <span className="block truncate text-[13px] font-medium">
              {formatDateBD(row.appointment_at, locale)} ·{" "}
              {formatTimeBD(row.appointment_at, locale)}
            </span>
            <span className="block truncate text-[13px] text-muted-foreground">
              {row.patient_phone ? formatPhoneDisplay(row.patient_phone) : "—"}
              {row.doctor_name ? ` · ${labels.doctor}: ${row.doctor_name}` : ""}
            </span>
          </span>
          <span className="flex shrink-0 flex-col items-end gap-1.5">
            <span className="max-w-[7.5rem] [&>*]:whitespace-normal [&>*]:text-center">
              <AppointmentStatusBadge
                status={row.status}
                overdue={overdue}
                labels={labels}
              />
            </span>
            <ChevronRight
              className="size-4 text-muted-foreground"
              aria-hidden="true"
            />
          </span>
        </div>
        {row.note ? (
          <p className="mt-2 line-clamp-2 break-words text-[13px] text-muted-foreground sm:pl-[3.25rem]">
            {row.note}
          </p>
        ) : null}
        <div className="mt-2.5 flex flex-col gap-2 sm:pl-[3.25rem]">
          {whatsappUrl ? (
            <div>
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg bg-[#25D366] px-3 text-sm font-medium text-white shadow-sm transition hover:brightness-110 sm:w-auto"
              >
                <WhatsappIcon className="size-4 shrink-0" />{" "}
                {labels.whatsappReminder}
              </a>
            </div>
          ) : null}
          <AppointmentStatusActions appointmentId={row.id} status={row.status} />
        </div>
      </CardContent>
    </Card>
  );
}
