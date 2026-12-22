import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, CalendarClock, Layers, Package, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { BackLink } from "@/components/layout/back-link";
import { dosageFormIcon } from "@/components/directory/dosage-form-icon";
import { getServerDictionary, getServerLocale } from "@/lib/i18n/server";
import { medicineDisplayName } from "@/lib/search";
import { shortBatchNo, shortDosageFormLabel } from "@/lib/medicine-labels";
import { piecesPerStrip, stripPrice } from "@/lib/strip-pricing";
import { summarizeMedicineStock } from "@/lib/medicine-stock-summary";
import { BatchForm } from "@/components/inventory/batch-form";
import { formatBDT, formatBDTCompact } from "@/lib/money";
import { formatDateBD, formatMonthYearBD, todayDhakaISO } from "@/lib/dates";
import {
  getMedicine,
  listBatches,
  listBranches,
} from "@/lib/server/inventory";
import { deactivateMedicineFormAction } from "@/lib/server/inventory-actions";
import { getActiveMembershipForUser, getCurrentRole } from "@/lib/server/membership";
import { canPerform } from "@/lib/server/permissions";
import { canPerformForOrg } from "@/lib/server/module-access";

/**
 * Medicine detail: summary chips (stock, batches, nearest expiry,
 * strip/piece price), tidy details, batch cards on phone / table
 * on wider screens, and the add-batch form. Owner / Manager only
 * for editing, adding batches and deactivating — enforced by the
 * server actions too. Purchase price stays Owner-only (cost.view).
 */
function formIcon(dosageForm: string | null) {
  const FormIcon = dosageFormIcon(dosageForm);
  return <FormIcon className="size-6" aria-hidden="true" />;
}

export default async function MedicineDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const medicine = await getMedicine(id);
  if (!medicine) notFound();
  const [allBatches, branches, role, membership, t, locale] =
    await Promise.all([
      listBatches(),
      listBranches(),
      getCurrentRole(),
      getActiveMembershipForUser(),
      getServerDictionary(),
      getServerLocale(),
    ]);
  const batches = allBatches.filter((b) => b.medicine_id === id);
  const canManage = membership
    ? await canPerformForOrg(
        membership.organization_id,
        role,
        "medicines.manage",
      )
    : false;
  const canViewCost = canPerform(role, "cost.view");
  const today = todayDhakaISO();
  const summary = summarizeMedicineStock([medicine], batches, today)[
    medicine.id
  ];
  const pieces = piecesPerStrip(medicine.pack_size);
  const formLabel = shortDosageFormLabel(medicine.dosage_form);

  const statusLabel =
    summary.status === "low"
      ? t.inventory.lowStock
      : summary.status === "out"
        ? t.inventory.outOfStock
        : summary.status === "expired"
          ? t.inventory.expired
          : summary.status === "expiring"
            ? t.inventory.expiringSoon
            : null;

  const stats = [
    {
      icon: Package,
      label: t.inventory.totalStock,
      value: String(summary.stock),
    },
    {
      icon: Layers,
      label: t.inventory.batches,
      value: String(summary.batchCount),
    },
    {
      icon: CalendarClock,
      label: t.inventory.nearestExpiry,
      value: summary.nearestExpiry
        ? formatMonthYearBD(summary.nearestExpiry, locale)
        : "—",
    },
  ];

  return (
    <div>
      <BackLink href="/medicines" label={t.inventory.backToMedicines} />
      <PageHeader
        title={medicineDisplayName(medicine.brand_name, medicine.strength)}
        description={[medicine.generic_name, medicine.dosage_form]
          .filter(Boolean)
          .join(" · ")}
        actions={
          canManage ? (
            <Button asChild variant="secondary">
              <Link href={`/medicines/${medicine.id}/edit`}>
                <Pencil className="size-4" aria-hidden="true" />{" "}
                {t.inventory.edit}
              </Link>
            </Button>
          ) : undefined
        }
      />

      <div className="mb-4 flex items-center gap-3">
        <span className="flex w-12 shrink-0 flex-col items-center gap-0.5">
          <span className="flex size-10 items-center justify-center rounded-xl bg-brand-50 text-brand-700 dark:bg-brand-950">
            {formIcon(medicine.dosage_form)}
          </span>
          {formLabel ? (
            <span className="line-clamp-2 w-full break-words text-center text-[10px] leading-tight text-muted-foreground">
              {formLabel}
            </span>
          ) : null}
        </span>
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          {summary.unitPrice !== null ? (
            <span className="rounded-full bg-brand-50 px-2.5 py-1 text-sm font-bold text-brand-800 ring-1 ring-inset ring-brand-100 dark:bg-brand-950 dark:text-brand-100">
              {pieces
                ? `${formatBDTCompact(stripPrice(summary.unitPrice, pieces), locale)}/${t.pos.strip}`
                : formatBDTCompact(summary.unitPrice, locale)}
            </span>
          ) : null}
          {summary.unitPrice !== null && pieces ? (
            <span className="text-xs text-muted-foreground">
              {`${formatBDTCompact(summary.unitPrice, locale)}/${t.pos.piece}`}
            </span>
          ) : null}
          {statusLabel ? (
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs font-semibold ${
                summary.status === "low" || summary.status === "expiring"
                  ? "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200"
                  : "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-200"
              }`}
            >
              <AlertTriangle className="size-3.5" aria-hidden="true" />
              {statusLabel}
            </span>
          ) : null}
        </div>
      </div>

      <div className="mb-6 grid grid-cols-3 gap-2 sm:gap-3">
        {stats.map((stat) => (
          <Card key={stat.label}>
            <CardContent className="flex flex-col items-center gap-0.5 px-2 py-3 text-center">
              <stat.icon
                className="size-4 text-brand-700"
                aria-hidden="true"
              />
              <span className="text-base font-bold leading-tight">
                {stat.value}
              </span>
              <span className="text-[11px] leading-tight text-muted-foreground">
                {stat.label}
              </span>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="mb-6 grid gap-4 sm:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>{t.inventory.details}</CardTitle>
          </CardHeader>
          <CardContent className="text-sm leading-relaxed">
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2">
              <dt className="text-muted-foreground">
                {t.inventory.manufacturer}
              </dt>
              <dd className="min-w-0 break-words">
                {medicine.manufacturer ?? "—"}
              </dd>
              <dt className="text-muted-foreground">{t.inventory.barcode}</dt>
              <dd className="min-w-0 break-words">
                {medicine.barcode ?? "—"}
              </dd>
              <dt className="text-muted-foreground">
                {t.inventory.piecesPerStrip}
              </dt>
              <dd>{pieces ?? medicine.pack_size ?? "—"}</dd>
              <dt className="text-muted-foreground">{t.inventory.unit}</dt>
              <dd>{medicine.unit ?? "—"}</dd>
              <dt className="text-muted-foreground">
                {t.inventory.minStock}
              </dt>
              <dd>{medicine.min_stock}</dd>
            </dl>
          </CardContent>
        </Card>
        {canManage ? (
          <Card>
            <CardHeader>
              <CardTitle>{t.inventory.addBatch}</CardTitle>
            </CardHeader>
            <CardContent>
              <BatchForm
                medicines={[medicine]}
                branches={branches}
                preselectedMedicineId={medicine.id}
              />
            </CardContent>
          </Card>
        ) : null}
      </div>

      <h2 className="mb-3 text-lg font-semibold">{t.inventory.batches}</h2>
      {batches.length === 0 ? (
        <Card>
          <CardContent className="pt-6 text-sm leading-relaxed text-muted-foreground">
            {t.inventory.noBatches}
          </CardContent>
        </Card>
      ) : (
        <>
          <ul className="space-y-2 md:hidden">
            {batches.map((batch) => {
              const expired = batch.expiry_date < today;
              return (
                <li key={batch.id}>
                  <Card>
                    <CardContent className="px-4 py-3">
                      <div className="flex items-center justify-between gap-2">
                        <Link
                          href={`/inventory/${batch.id}`}
                          className="min-w-0 truncate font-semibold text-brand-700 hover:underline"
                        >
                          {t.inventory.batchNo}:{" "}
                          {shortBatchNo(batch.batch_no) ?? batch.batch_no}
                        </Link>
                        <span className="shrink-0 rounded-full bg-brand-50 px-2 py-0.5 text-xs font-bold text-brand-800 ring-1 ring-inset ring-brand-100 dark:bg-brand-950 dark:text-brand-100">
                          {pieces
                            ? `${formatBDTCompact(stripPrice(batch.selling_price, pieces), locale)}/${t.pos.strip}`
                            : formatBDTCompact(batch.selling_price, locale)}
                        </span>
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                        {t.pos.inStock.replace(
                          "{n}",
                          String(batch.quantity_on_hand),
                        )}{" "}
                        · {t.inventory.expiryDate}:{" "}
                        {formatDateBD(batch.expiry_date, locale)}
                        {canViewCost
                          ? ` · ${t.inventory.purchasePrice}: ${formatBDT(batch.purchase_price, locale)}`
                          : ""}
                      </p>
                      {expired ? (
                        <span className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-semibold text-red-700 dark:bg-red-950 dark:text-red-200">
                          <AlertTriangle
                            className="size-3"
                            aria-hidden="true"
                          />
                          {t.inventory.expired}
                        </span>
                      ) : null}
                    </CardContent>
                  </Card>
                </li>
              );
            })}
          </ul>
          <Card className="hidden md:block">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b text-muted-foreground">
                    <th scope="col" className="px-4 py-3 font-medium">
                      {t.inventory.batchNo}
                    </th>
                    <th scope="col" className="px-4 py-3 font-medium">
                      {t.inventory.expiryDate}
                    </th>
                    {canViewCost ? (
                      <th scope="col" className="px-4 py-3 font-medium">
                        {t.inventory.purchasePrice}
                      </th>
                    ) : null}
                    <th scope="col" className="px-4 py-3 font-medium">
                      {t.inventory.sellingPrice}
                    </th>
                    <th scope="col" className="px-4 py-3 font-medium">
                      {t.inventory.stock}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {batches.map((batch) => (
                    <tr key={batch.id} className="border-b last:border-0">
                      <td className="px-4 py-3">
                        <Link
                          href={`/inventory/${batch.id}`}
                          className="font-medium text-brand-700 hover:underline"
                        >
                          {batch.batch_no}
                        </Link>
                        {batch.expiry_date < today ? (
                          <span className="ml-2 rounded-full bg-red-100 px-1.5 py-0.5 text-[11px] font-semibold text-red-700 dark:bg-red-950 dark:text-red-200">
                            {t.inventory.expired}
                          </span>
                        ) : null}
                      </td>
                      <td className="px-4 py-3">
                        {formatDateBD(batch.expiry_date, locale)}
                      </td>
                      {canViewCost ? (
                        <td className="px-4 py-3">
                          {formatBDT(batch.purchase_price, locale)}
                        </td>
                      ) : null}
                      <td className="px-4 py-3">
                        {formatBDT(batch.selling_price, locale)}
                      </td>
                      <td className="px-4 py-3">{batch.quantity_on_hand}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}

      {canManage ? (
        <form
          action={deactivateMedicineFormAction.bind(null, medicine.id)}
          className="mt-6"
        >
          <Button type="submit" variant="outline">
            {t.inventory.deactivateMedicine}
          </Button>
        </form>
      ) : null}
    </div>
  );
}
