import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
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
          <CardContent className="pt-6 text-sm leading-relaxed text-muted-foreground">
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
        description={p.savedOn.replace(
          "{date}",
          formatDateTimeBD(row.created_at, locale),
        )}
        actions={
          <Button variant="secondary" asChild>
            <Link href="/prescriptions">{p.backToPrescriptions}</Link>
          </Button>
        }
      />

      <div className="flex flex-col gap-6">
        <Card>
          <CardContent className="flex flex-col gap-4 pt-6">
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
                className="max-h-[32rem] w-auto max-w-full rounded-xl border object-contain"
              />
            ) : (
              <p className="text-sm text-muted-foreground">{p.photoMissing}</p>
            )}
            <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {detail(p.patient, row.patient_name)}
              {detail(p.phone, row.patient_phone ?? "—")}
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
              {row.note ? detail(p.note, row.note) : null}
            </dl>
            <div>
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-10 items-center gap-2 rounded-md bg-[#25D366] px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:brightness-110"
              >
                <WhatsappIcon className="size-5" /> {p.whatsappReminder}
              </a>
            </div>
          </CardContent>
        </Card>

        {canDelete ? <DeletePrescriptionButton prescriptionId={row.id} /> : null}
      </div>
    </div>
  );
}
