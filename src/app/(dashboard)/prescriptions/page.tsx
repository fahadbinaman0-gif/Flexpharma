import Link from "next/link";
import { connection } from "next/server";
import { ChevronRight, Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/layout/page-header";
import { RefillBadge } from "@/components/prescriptions/refill-badge";
import { WhatsappIcon } from "@/components/icons/whatsapp-icon";
import { listPrescriptions } from "@/lib/server/prescriptions";
import { getActiveMembershipForUser } from "@/lib/server/membership";
import {
  buildRefillWhatsAppUrl,
  isRefillDue,
  refillStatus,
} from "@/lib/prescriptions";
import { formatDateBD, todayDhakaISO } from "@/lib/dates";
import { getServerDictionary, getServerLocale } from "@/lib/i18n/server";
import type { Dictionary } from "@/lib/i18n/dictionary";
import type { PrescriptionRow } from "@/lib/supabase/database.types";
import { formatPhoneDisplay } from "@/lib/phone-display";

/**
 * Prescriptions list — photo records with patient name/phone, plus
 * the refill-due section (due within 3 days or overdue) with a
 * one-tap WhatsApp reminder per patient. Access follows the
 * Owner's module switch: the dashboard layout refuses direct
 * visits when it is off, and the server reads re-check it.
 * Before migration 0045 is applied the table is missing and the
 * page shows a clear "not set up yet" state instead of crashing.
 */
export default async function PrescriptionsPage({
  searchParams,
}: {
  searchParams?: Promise<{ q?: string }>;
}) {
  await connection();
  const params = (await searchParams) ?? {};
  const q = (params.q ?? "").trim();
  const t = await getServerDictionary();
  const locale = await getServerLocale();
  const p = t.prescriptions;
  const today = todayDhakaISO();
  const [{ available, rows }, membership] = await Promise.all([
    listPrescriptions(q || undefined),
    getActiveMembershipForUser(),
  ]);
  const pharmacyName = membership?.organizations?.name ?? "";

  const withStatus = rows.map((row) => ({
    row,
    status: refillStatus(row.refill_due_date, today),
  }));
  const due = withStatus
    .filter(({ status }) => isRefillDue(status))
    .sort((a, b) =>
      (a.row.refill_due_date ?? "").localeCompare(b.row.refill_due_date ?? ""),
    );

  return (
    <div>
      <PageHeader
        title={p.title}
        description={p.description}
        actions={
          <Button asChild>
            <Link href="/prescriptions/new">
              <Plus className="size-4" aria-hidden="true" /> {p.addPrescription}
            </Link>
          </Button>
        }
      />

      {!available ? (
        <Card>
          <CardContent className="p-4 text-sm leading-relaxed text-muted-foreground">
            {p.notSetUp}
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
                placeholder={p.searchPlaceholder}
                className="h-11 min-w-0 rounded-xl pl-9"
                aria-label={t.common.search}
              />
            </span>
            <Button type="submit" variant="secondary" className="h-11 shrink-0">
              {t.common.search}
            </Button>
          </form>

          <div className="grid grid-cols-2 gap-2.5">
            <Card>
              <CardContent className="p-3.5">
                <p className="truncate text-xs text-muted-foreground">{p.title}</p>
                <p className="mt-0.5 text-xl font-bold tabular-nums">{rows.length}</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-3.5">
                <p className="truncate text-xs text-muted-foreground">
                  {p.refillDueTitle}
                </p>
                <p className="mt-0.5 text-xl font-bold tabular-nums">{due.length}</p>
              </CardContent>
            </Card>
          </div>

          {!q && due.length > 0 ? (
            <section aria-label={p.refillDueTitle}>
              <h2 className="flex items-center gap-2 text-[15px] font-semibold">
                {p.refillDueTitle}
                <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium tabular-nums text-muted-foreground">
                  {due.length}
                </span>
              </h2>
              <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
                {p.refillDueDesc}
              </p>
              <div className="mt-2.5 flex flex-col gap-2.5">
                {due.map(({ row, status }) => (
                  <PrescriptionCard
                    key={row.id}
                    row={row}
                    status={status}
                    labels={p}
                    locale={locale}
                    whatsappUrl={buildRefillWhatsAppUrl({
                      template: p.whatsappMessage,
                      patientName: row.patient_name,
                      pharmacyName,
                      patientPhone: row.patient_phone,
                    })}
                  />
                ))}
              </div>
            </section>
          ) : null}

          {rows.length === 0 ? (
            <Card>
              <CardContent className="p-4 text-sm leading-relaxed text-muted-foreground">
                {q ? p.noSearchResults : p.noPrescriptions}
              </CardContent>
            </Card>
          ) : (
            <section aria-label={p.title}>
              <h2 className="mb-2.5 flex items-center gap-2 text-[15px] font-semibold">
                {p.title}
                <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium tabular-nums text-muted-foreground">
                  {rows.length}
                </span>
              </h2>
              <div className="flex flex-col gap-2.5">
              {withStatus.map(({ row, status }) => (
                <PrescriptionCard
                  key={row.id}
                  row={row}
                  status={status}
                  labels={p}
                  locale={locale}
                />
              ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}

function PrescriptionCard({
  row,
  status,
  labels,
  locale,
  whatsappUrl,
}: {
  row: PrescriptionRow;
  status: ReturnType<typeof refillStatus>;
  labels: Dictionary["prescriptions"];
  locale: "en" | "bn";
  whatsappUrl?: string;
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
              href={`/prescriptions/${row.id}`}
              className="block truncate text-[15px] font-semibold hover:underline"
            >
              {row.patient_name}
            </Link>
            <span className="block truncate text-[13px] text-muted-foreground">
              {row.patient_phone ? formatPhoneDisplay(row.patient_phone) : "—"}
              {row.doctor_name ? ` · ${labels.doctor}: ${row.doctor_name}` : ""}
            </span>
          </span>
          <ChevronRight
            className="size-4 shrink-0 text-muted-foreground"
            aria-hidden="true"
          />
        </div>
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 sm:pl-[3.25rem]">
          <p className="min-w-0 text-[13px] text-muted-foreground">
            {labels.prescriptionDate}:{" "}
            {formatDateBD(row.prescription_date, locale)}
            {row.refill_due_date
              ? ` · ${labels.refillOn.replace(
                  "{date}",
                  formatDateBD(row.refill_due_date, locale),
                )}`
              : ""}
          </p>
          <span className="shrink-0 [&>*]:whitespace-normal [&>*]:text-center">
            <RefillBadge status={status} labels={labels} />
          </span>
        </div>
        {whatsappUrl ? (
          <div className="mt-2.5 sm:pl-[3.25rem]">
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
      </CardContent>
    </Card>
  );
}
