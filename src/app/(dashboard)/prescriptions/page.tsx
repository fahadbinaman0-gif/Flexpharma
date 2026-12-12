import Link from "next/link";
import { connection } from "next/server";
import { Plus, Search } from "lucide-react";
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
          <CardContent className="pt-6 text-sm leading-relaxed text-muted-foreground">
            {p.notSetUp}
          </CardContent>
        </Card>
      ) : (
        <div className="flex flex-col gap-6">
          <form method="get" className="flex min-w-0 gap-2">
            <Input
              name="q"
              defaultValue={q}
              placeholder={p.searchPlaceholder}
              className="min-w-0 flex-1"
              aria-label={t.common.search}
            />
            <Button type="submit" variant="secondary" className="shrink-0">
              <Search className="size-4" aria-hidden="true" /> {t.common.search}
            </Button>
          </form>

          {!q && due.length > 0 ? (
            <section aria-label={p.refillDueTitle}>
              <h2 className="text-lg font-semibold tracking-tight">
                {p.refillDueTitle}
              </h2>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                {p.refillDueDesc}
              </p>
              <div className="mt-3 flex flex-col gap-3">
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
              <CardContent className="pt-6 text-sm leading-relaxed text-muted-foreground">
                {q ? p.noSearchResults : p.noPrescriptions}
              </CardContent>
            </Card>
          ) : (
            <div className="flex flex-col gap-3">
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
    <Card>
      <CardContent className="flex flex-col gap-2 pt-6">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <Link
            href={`/prescriptions/${row.id}`}
            className="min-w-0 font-medium text-brand-700 hover:underline"
          >
            {row.patient_name}
          </Link>
          <RefillBadge status={status} labels={labels} />
        </div>
        <p className="text-sm text-muted-foreground">
          {row.patient_phone ?? "—"}
          {row.doctor_name ? ` · ${labels.doctor}: ${row.doctor_name}` : ""}
        </p>
        <p className="text-sm text-muted-foreground">
          {labels.prescriptionDate}:{" "}
          {formatDateBD(row.prescription_date, locale)}
          {row.refill_due_date
            ? ` · ${labels.refillOn.replace(
                "{date}",
                formatDateBD(row.refill_due_date, locale),
              )}`
            : ""}
        </p>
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
      </CardContent>
    </Card>
  );
}
