import { notFound } from "next/navigation";
import { Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { BackLink } from "@/components/layout/back-link";
import { DirectoryPagination } from "@/components/directory/pagination";
import { AddStockButton } from "@/components/medicines/add-stock-button";
import { addCatalogMedicineFormAction } from "@/lib/server/catalog-actions";
import {
  catalogAlreadyAdded,
  listMedicineKeys,
} from "@/lib/server/catalog";
import {
  DIRECTORY_PAGE_SIZE,
  decodeDirectoryParam,
  directoryPage,
  getDirectoryGenericFilters,
  listDirectoryGenericBrands,
} from "@/lib/server/directory";
import { getActiveMembershipForUser, getCurrentRole } from "@/lib/server/membership";
import { canPerformForOrg } from "@/lib/server/module-access";
import { getServerDictionary, getServerLocale } from "@/lib/i18n/server";
import { CatalogMedicineRow } from "@/components/directory/catalog-medicine-row";
import { PremiumSelect } from "@/components/ui/premium-select";

const SELECT_CLASS =
  "flex h-10 min-w-0 w-full sm:w-auto rounded-xl border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/**
 * Generic page (MedEx "generic detail"): every brand that carries
 * this generic, with company and strength filters and name or price
 * sorting. A row opens its brand page; the Add button copies that
 * exact strength into the pharmacy.
 */
export default async function DirectoryGenericPage({
  params,
  searchParams,
}: {
  params: Promise<{ name: string }>;
  searchParams?: Promise<{
    company?: string;
    strength?: string;
    sort?: string;
    page?: string;
  }>;
}) {
  const { name: rawName } = await params;
  const name = decodeDirectoryParam(rawName);
  const query = (await searchParams) ?? {};
  const company = query.company ?? null;
  const strength = query.strength ?? null;
  const sort = query.sort === "price" ? "price" : "name";
  const page = directoryPage(query.page);
  const filters = await getDirectoryGenericFilters(name);
  if (
    filters.manufacturers.length === 0 &&
    filters.strengths.length === 0
  ) {
    notFound();
  }
  const { rows, total } = await listDirectoryGenericBrands({
    generic: name,
    company,
    strength,
    sort,
    page,
  });
  const totalPages = Math.max(1, Math.ceil(total / DIRECTORY_PAGE_SIZE));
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
  const locale = await getServerLocale();
  const extraParams: Record<string, string> = {};
  if (company) extraParams.company = company;
  if (strength) extraParams.strength = strength;
  if (sort === "price") extraParams.sort = "price";

  return (
    <div>
      <PageHeader
        title={name}
        description={t.directory.brandCount.replace(
          "{count}",
          total.toLocaleString("en-US"),
        )}
        actions={
          <BackLink
            href="/directory/generics"
            label={t.directory.backToGenerics}
            className="mb-0"
          />
        }
      />

      <form method="get" className="mb-4 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        <label className="sr-only" htmlFor="company-filter">
          {t.directory.filterByCompany}
        </label>
        <PremiumSelect
          id="company-filter"
          name="company"
          defaultValue={company ?? ""}
          className={SELECT_CLASS}
        >
          <option value="">{t.directory.allCompanies}</option>
          {filters.manufacturers.map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </PremiumSelect>
        <label className="sr-only" htmlFor="strength-filter">
          {t.directory.filterByStrength}
        </label>
        <PremiumSelect
          id="strength-filter"
          name="strength"
          defaultValue={strength ?? ""}
          className={SELECT_CLASS}
        >
          <option value="">{t.directory.allStrengths}</option>
          {filters.strengths.map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </PremiumSelect>
        <label className="sr-only" htmlFor="sort-filter">
          {t.directory.sortBy}
        </label>
        <PremiumSelect
          id="sort-filter"
          name="sort"
          defaultValue={sort}
          className={SELECT_CLASS}
        >
          <option value="name">{t.directory.sortName}</option>
          <option value="price">{t.directory.sortPrice}</option>
        </PremiumSelect>
        <Button type="submit" variant="secondary">
          {t.common.search}
        </Button>
      </form>

      {rows.length === 0 ? (
        <Card>
          <p className="px-4 py-6 text-sm text-muted-foreground">
            {t.directory.noBrands}
          </p>
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <ul className="divide-y">
            {rows.map((entry) => {
              const added = catalogAlreadyAdded(entry, keys);
              return (
                <li key={entry.id}>
                  <CatalogMedicineRow
                    href={`/directory/brands/${encodeURIComponent(entry.brand_name)}`}
                    brandName={entry.brand_name}
                    strength={entry.strength}
                    genericName={entry.generic_name}
                    manufacturer={entry.manufacturer}
                    dosageForm={entry.dosage_form}
                    retailPrice={entry.retail_price}
                    locale={locale}
                    actions={
                      <>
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
                      </>
                    }
                  />
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      <DirectoryPagination
        baseHref={`/directory/generics/${encodeURIComponent(name)}`}
        page={page}
        totalPages={totalPages}
        extraParams={extraParams}
      />
    </div>
  );
}
