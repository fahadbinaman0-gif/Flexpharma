import Link from "next/link";
import { notFound } from "next/navigation";
import { Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { addCatalogMedicineFormAction } from "@/lib/server/catalog-actions";
import {
  catalogAlreadyAdded,
  getCatalogEntry,
  listMedicineKeys,
} from "@/lib/server/catalog";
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
  const role = await getCurrentRole();
  const membership = await getActiveMembershipForUser();
  const canManage = membership
    ? await canPerformForOrg(
        membership.organization_id,
        role,
        "medicines.manage",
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
    { label: t.catalog.sourceRef, value: entry.source_ref ?? "—" },
  ];

  return (
    <div>
      <PageHeader
        title={entry.brand_name}
        description={`${systemLabel}${entry.strength ? ` · ${entry.strength}` : ""}${entry.dosage_form ? ` · ${entry.dosage_form}` : ""}`}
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
            <Button variant="secondary" asChild>
              <Link href="/medicines/catalog">{t.catalog.backToCatalog}</Link>
            </Button>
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

      <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
        {t.catalog.attribution}
      </p>
    </div>
  );
}
