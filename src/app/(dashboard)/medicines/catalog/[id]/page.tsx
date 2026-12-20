import Link from "next/link";
import { notFound } from "next/navigation";
import { Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { BackLink } from "@/components/layout/back-link";
import { AddStockButton } from "@/components/medicines/add-stock-button";
import { addCatalogMedicineFormAction } from "@/lib/server/catalog-actions";
import { medicineDisplayName } from "@/lib/search";
import {
  catalogAlreadyAdded,
  findCatalogMedicineId,
  getCatalogEntry,
  listMedicineKeys,
} from "@/lib/server/catalog";
import { getMedicine } from "@/lib/server/inventory";
import { listDirectoryBrandVariants } from "@/lib/server/directory";
import { getActiveMembershipForUser, getCurrentRole } from "@/lib/server/membership";
import { canPerformForOrg } from "@/lib/server/module-access";
import { getServerDictionary } from "@/lib/i18n/server";
import { formatBDT } from "@/lib/money";

/**
 * Catalog detail (catalog display polish 2026-12-01) — every field of
 * one DGDA-registered medicine, laid out so it is easy to read, with
 * the one-tap Add to the pharmacy. The catalog row itself is never
 * edited.
 */
export default async function CatalogDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const entry = await getCatalogEntry(id);
  if (!entry) notFound();
  const keys = await listMedicineKeys();
  const added = catalogAlreadyAdded(entry, keys);
  // Pack size lives only on the pharmacy's own medicine row (the
  // owner types it when adding the medicine) — the shared catalog
  // has no pack-size column, and BDMedData ships none. Show it when
  // this catalog row is already in the pharmacy, "—" otherwise.
  const ownMedicineId = findCatalogMedicineId(entry, keys);
  const ownMedicine = ownMedicineId
    ? await getMedicine(ownMedicineId)
    : null;
  // Other strengths and forms of the same brand (directory
  // migration 0035) — the "also available as" list on a MedEx
  // brand page. The current row is left out.
  const variants = (await listDirectoryBrandVariants(entry.brand_name)).filter(
    (row) => row.id !== entry.id,
  );
  const role = await getCurrentRole();
  const membership = await getActiveMembershipForUser();
  const canManage = membership
    ? await canPerformForOrg(
        membership.organization_id,
        role,
        "medicines.manage",
      )
    : false;
  // The one-tap Add to stock needs the Owner's Inventory switch.
  const canAddStock = membership
    ? await canPerformForOrg(
        membership.organization_id,
        role,
        "inventory.manage",
      )
    : false;
  const t = await getServerDictionary();
  const systemLabel =
    entry.system === "allopathic"
      ? t.catalog.systemAllopathic
      : entry.system === "ayurvedic"
        ? t.catalog.systemAyurvedic
        : entry.system === "herbal"
          ? t.catalog.systemHerbal
          : entry.system === "homeopathic_biochemic"
            ? t.catalog.systemHomeopathic
            : t.catalog.systemUnani;
  const useForLabel =
    entry.use_for === "Human"
      ? t.catalog.human
      : entry.use_for === "Animal"
        ? t.catalog.animal
        : "—";

  const fields: { label: string; value: string }[] = [
    { label: t.inventory.brandName, value: entry.brand_name },
    { label: t.inventory.genericName, value: entry.generic_name ?? "—" },
    { label: t.inventory.strength, value: entry.strength ?? "—" },
    { label: t.inventory.dosageForm, value: entry.dosage_form ?? "—" },
    { label: t.inventory.manufacturer, value: entry.manufacturer ?? "—" },
    { label: t.catalog.useFor, value: useForLabel },
    {
      label: t.catalog.retailPrice,
      value:
        entry.retail_price === null ? "—" : formatBDT(entry.retail_price),
    },
    // Pack size & per-piece price (Patient Aid video, 2026-12-08):
    // the unit price above is one single unit; the pack size card
    // next to it says how many units the pack holds, when known.
    { label: t.inventory.packSize, value: ownMedicine?.pack_size ?? "—" },
    { label: t.catalog.sourceRef, value: entry.source_ref ?? "—" },
  ];

  return (
    <div>
      <PageHeader
        title={medicineDisplayName(entry.brand_name, entry.strength)}
        description={`${systemLabel}${entry.dosage_form ? ` · ${entry.dosage_form}` : ""}`}
        actions={
          <div className="flex gap-2">
            {added ? (
              <Badge variant="secondary">{t.catalog.added}</Badge>
            ) : canManage ? (
              <form action={addCatalogMedicineFormAction.bind(null, entry.id)}>
                <Button type="submit">
                  <Plus className="size-4" aria-hidden="true" /> {t.catalog.add}
                </Button>
              </form>
            ) : null}
            <AddStockButton entry={entry} canAddStock={canAddStock} />
            {entry.generic_name ? (
              <Button variant="secondary" asChild>
                <Link
                  href={`/directory/generics/${encodeURIComponent(entry.generic_name)}`}
                >
                  {t.catalog.otherBrands}
                </Link>
              </Button>
            ) : null}
            <BackLink
              href="/medicines/catalog"
              label={t.catalog.backToCatalog}
              className="mb-0"
            />
          </div>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {fields.map((field) => (
          <Card key={field.label}>
            <CardContent className="pt-6">
              <p className="text-xs text-muted-foreground">{field.label}</p>
              <p className="mt-1 font-medium">{field.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {variants.length > 0 ? (
        <div className="mt-6">
          <h2 className="mb-3 text-sm font-medium text-muted-foreground">
            {t.directory.alsoAvailable}
          </h2>
          <Card>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b text-muted-foreground">
                    <th scope="col" className="px-4 py-3 font-medium">
                      {t.inventory.strength}
                    </th>
                    <th scope="col" className="px-4 py-3 font-medium">
                      {t.inventory.dosageForm}
                    </th>
                    <th scope="col" className="px-4 py-3 font-medium">
                      {t.inventory.manufacturer}
                    </th>
                    <th scope="col" className="px-4 py-3 font-medium">
                      {t.catalog.retailPrice}
                    </th>
                    <th scope="col" className="px-4 py-3 font-medium">
                      <span className="sr-only">{t.catalog.add}</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {variants.map((row) => {
                    const rowAdded = catalogAlreadyAdded(row, keys);
                    return (
                      <tr key={row.id} className="border-b last:border-0">
                        <td className="px-4 py-3">
                          <Link
                            href={`/medicines/catalog/${row.id}`}
                            className="font-medium text-brand-700 hover:underline"
                          >
                            {row.strength ?? "—"}
                          </Link>
                        </td>
                        <td className="px-4 py-3">
                          {row.dosage_form ?? "—"}
                        </td>
                        <td className="px-4 py-3">
                          {row.manufacturer ?? "—"}
                        </td>
                        <td className="px-4 py-3">
                          {row.retail_price === null
                            ? "—"
                            : formatBDT(row.retail_price)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          {rowAdded ? (
                            <Badge variant="secondary">
                              {t.catalog.added}
                            </Badge>
                          ) : canManage ? (
                            <form
                              action={addCatalogMedicineFormAction.bind(
                                null,
                                row.id,
                              )}
                            >
                              <Button type="submit" size="sm">
                                <Plus className="size-4" aria-hidden="true" />{" "}
                                {t.catalog.add}
                              </Button>
                            </form>
                          ) : null}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      ) : null}

      <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
        {t.catalog.attribution}
      </p>
    </div>
  );
}
