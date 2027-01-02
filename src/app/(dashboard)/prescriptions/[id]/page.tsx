import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { BackLink } from "@/components/layout/back-link";
import { RefillBadge } from "@/components/prescriptions/refill-badge";
import { DeletePrescriptionButton } from "@/components/prescriptions/delete-prescription-button";
import { WhatsappIcon } from "@/components/icons/whatsapp-icon";
import {
  getPrescription,
  getPrescriptionPhotoUrl,
} from "@/lib/server/prescriptions";
import { getActiveMembershipForUser } from "@/lib/server/membership";
import { buildRefillWhatsAppUrl, refillStatus } from "@/lib/prescriptions";
import { formatDateBD, formatDateTimeBD, todayDhakaISO } from "@/lib/dates";
import { getServerDictionary, getServerLocale } from "@/lib/i18n/server";
import { formatPhoneDisplay } from "@/lib/phone-display";

/**
 * One prescription: the photo (private bucket, signed URL created
 * server-side only after the module permission check), the typed
 * fields, refill status, WhatsApp reminder, and delete for
 * Owner/Manager.
 */
export default async function PrescriptionDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await connection();
  const { id } = await params;
  const t = await getServerDictionary();
  const locale = await getServerLocale();
  const p = t.prescriptions;
  const [{ available, row }, membership] = await Promise.all([
    getPrescription(id),
    getActiveMembershipForUser(),
  ]);

  if (!available) {
    return (
      <div>
        <PageHeader title={p.title} description={p.description} />
        <Card>
          <CardContent className="p-4 text-sm leading-relaxed text-muted-foreground">
            {p.notSetUp}
          </CardContent>
        </Card>
      </div>
    );
  }
  if (!row) notFound();

  const photoUrl = await getPrescriptionPhotoUrl(row.photo_path);
  const status = refillStatus(row.refill_due_date, todayDhakaISO());
  const pharmacyName = membership?.organizations?.name ?? "";
  const canDelete =
    membership?.role === "owner" || membership?.role === "manager";
  const whatsappUrl = buildRefillWhatsAppUrl({
    template: p.whatsappMessage,
    patientName: row.patient_name,
    pharmacyName,
    patientPhone: row.patient_phone,
  });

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
        description={p.savedOn.replace(
          "{date}",
          formatDateTimeBD(row.created_at, locale),
        )}
        actions={
          <BackLink
            href="/prescriptions"
            label={p.backToPrescriptions}
            className="mb-0"
          />
        }
      />

      <div className="flex min-w-0 flex-col gap-4">
        <Card>
          <CardContent className="flex flex-col gap-3.5 p-4">
            <div>
              <RefillBadge status={status} labels={p} />
            </div>
            {photoUrl ? (
              // Signed URL to the private bucket; next/image cannot
              // optimise a short-lived signed URL.
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={photoUrl}
                alt={p.photo}
                className="max-h-[32rem] w-full rounded-xl border bg-muted/30 object-contain"
              />
            ) : (
              <p className="text-sm text-muted-foreground">{p.photoMissing}</p>
            )}
            <dl className="grid grid-cols-2 gap-2.5">
              {detail(p.patient, row.patient_name)}
              {detail(p.phone, row.patient_phone ? formatPhoneDisplay(row.patient_phone) : "—")}
              {detail(p.doctor, row.doctor_name ?? "—")}
              {detail(
                p.prescriptionDate,
                formatDateBD(row.prescription_date, locale),
              )}
              {row.refill_due_date
                ? detail(
                    p.refillDueTitle,
                    formatDateBD(row.refill_due_date, locale),
                  )
                : null}
              {row.note ? detail(p.note, row.note, true) : null}
            </dl>
          </CardContent>
        </Card>

        <div className="sticky bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-20 flex flex-wrap items-center gap-2 rounded-2xl border bg-card/95 p-2.5 shadow-lg backdrop-blur [&>div]:w-full">
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-10 min-w-0 flex-1 items-center justify-center gap-2 rounded-xl bg-[#25D366] px-3 text-sm font-medium text-white shadow-sm transition hover:brightness-110"
          >
            <WhatsappIcon className="size-4 shrink-0" /> {p.whatsappReminder}
          </a>
          {canDelete ? <DeletePrescriptionButton prescriptionId={row.id} /> : null}
        </div>
      </div>
    </div>
  );
}
