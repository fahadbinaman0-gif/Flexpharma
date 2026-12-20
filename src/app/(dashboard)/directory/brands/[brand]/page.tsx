import Link from "next/link";
import { notFound } from "next/navigation";
import { Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { BackLink } from "@/components/layout/back-link";
import { AddStockButton } from "@/components/medicines/add-stock-button";
import { addCatalogMedicineFormAction } from "@/lib/server/catalog-actions";
import {
  catalogAlreadyAdded,
  listMedicineKeys,
} from "@/lib/server/catalog";
import {
  decodeDirectoryParam,
  listDirectoryBrandVariants,
} from "@/lib/server/directory";
import { getActiveMembershipForUser, getCurrentRole } from "@/lib/server/membership";
import { canPerformForOrg } from "@/lib/server/module-access";
import { getServerDictionary } from "@/lib/i18n/server";
import { formatBDT } from "@/lib/money";

/**
 * Brand page (MedEx "brand detail"): every strength and form of one
 * brand, each row linking to its catalog detail page with the
 * one-tap Add. The header links on to the generic page and the
 * maker's company page. The catalog row itself is never edited.
 */
export default async function DirectoryBrandPage({
  params,
}: {
  params: Promise<{ brand: string }>;
}) {
  const { brand: rawBrand } = await params;
  const brand = decodeDirectoryParam(rawBrand);
  const variants = await listDirectoryBrandVariants(brand);
  if (variants.length === 0) notFound();
  const first = variants[0];
  const manufacturers = Array.from(
    new Set(
      variants
        .map((v) => v.manufacturer)
        .filter((m): m is string => m !== null),
    ),
  );
  const keys = await listMedicineKeys();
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
    first.system === "allopathic"
      ? t.catalog.systemAllopathic
      : first.system === "ayurvedic"
        ? t.catalog.systemAyurvedic
        : first.system === "herbal"
          ? t.catalog.systemHerbal
          : first.system === "homeopathic_biochemic"
            ? t.catalog.systemHomeopathic
            : t.catalog.systemUnani;

  return (
    <div>
      <PageHeader
        title={brand}
        description={`${systemLabel}${first.generic_name ? ` · ${first.generic_name}` : ""}`}
        actions={
          <div className="flex gap-2">
            {first.generic_name ? (
              <Button variant="secondary" asChild>
                <Link
                  href={`/directory/generics/${encodeURIComponent(first.generic_name)}`}
                >
                  {first.generic_name}
                </Link>
              </Button>
            ) : null}
            <BackLink
              href="/directory/brands"
              label={t.directory.backToBrands}
              className="mb-0"
            />
          </div>
        }
      />

      <div className="mb-4 flex flex-wrap gap-2">
        {manufacturers.map((name) => (
          <Link
            key={name}
            href={`/directory/companies/${encodeURIComponent(name)}`}
            className="rounded-full border border-brand-200 bg-white px-3 py-1 text-sm text-brand-700 shadow-sm hover:bg-brand-50 hover:shadow dark:bg-brand-950"
          >
            {name}
          </Link>
        ))}
      </div>

      <h2 className="mb-3 text-sm font-medium text-muted-foreground">
        {t.directory.alsoAvailable} (
        {t.directory.variantCount.replace(
          "{count}",
          String(variants.length),
        )}
        )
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
              {variants.map((entry) => {
                const added = catalogAlreadyAdded(entry, keys);
                return (
                  <tr key={entry.id} className="border-b last:border-0">
                    <td className="px-4 py-3">
                      <Link
                        href={`/medicines/catalog/${entry.id}`}
                        className="font-medium text-brand-700 hover:underline"
                      >
                        {entry.strength ?? "—"}
                      </Link>
                    </td>
                    <td className="px-4 py-3">{entry.dosage_form ?? "—"}</td>
                    <td className="px-4 py-3">{entry.manufacturer ?? "—"}</td>
                    <td className="px-4 py-3">
                      {entry.retail_price === null
                        ? "—"
                        : formatBDT(entry.retail_price)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-2">
                        {added ? (
                          <Badge variant="secondary">{t.catalog.added}</Badge>
                        ) : canManage ? (
                          <form
                            action={addCatalogMedicineFormAction.bind(
                              null,
                              entry.id,
                            )}
                          >
                            <Button type="submit" size="sm">
                              <Plus className="size-4" aria-hidden="true" />{" "}
                              {t.catalog.add}
                            </Button>
                          </form>
                        ) : null}
                        <AddStockButton
                          entry={entry}
                          canAddStock={canAddStock}
                        />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
        {t.catalog.attribution}
      </p>
    </div>
  );
}
