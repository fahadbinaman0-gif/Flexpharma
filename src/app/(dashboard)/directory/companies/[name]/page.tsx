import { notFound } from "next/navigation";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { BackLink } from "@/components/layout/back-link";
import { DirectoryPagination } from "@/components/directory/pagination";
import { DirectoryListRow } from "@/components/directory/catalog-medicine-row";
import { Pill } from "lucide-react";
import {
  DIRECTORY_PAGE_SIZE,
  decodeDirectoryParam,
  directoryPage,
  getDirectoryCompanyStats,
  listDirectoryBrands,
} from "@/lib/server/directory";
import { getServerDictionary } from "@/lib/i18n/server";
import type { MedicineCatalogRow } from "@/lib/supabase/database.types";

type CatalogSystem = MedicineCatalogRow["system"];

/**
 * Company page (MedEx "company detail"): how many brands, generics
 * and medicines this manufacturer has in the DGDA registry, then
 * its brands — each row opening the brand page. The registry has no
 * company profiles (no founding year, market share or address), so
 * this page shows only what the data actually holds.
 */
export default async function DirectoryCompanyPage({
  params,
  searchParams,
}: {
  params: Promise<{ name: string }>;
  searchParams?: Promise<{ page?: string }>;
}) {
  const { name: rawName } = await params;
  const name = decodeDirectoryParam(rawName);
  const page = directoryPage((await searchParams)?.page);
  const stats = await getDirectoryCompanyStats(name);
  if (!stats || stats.medicines === 0) notFound();
  const { rows, total } = await listDirectoryBrands({
    manufacturer: name,
    page,
  });
  const totalPages = Math.max(1, Math.ceil(total / DIRECTORY_PAGE_SIZE));
  const t = await getServerDictionary();
  const systemLabel = (s: CatalogSystem): string =>
    s === "allopathic"
      ? t.catalog.systemAllopathic
      : s === "ayurvedic"
        ? t.catalog.systemAyurvedic
        : s === "herbal"
          ? t.catalog.systemHerbal
          : s === "homeopathic_biochemic"
            ? t.catalog.systemHomeopathic
            : t.catalog.systemUnani;

  const statCards = [
    {
      label: t.directory.brands,
      count: stats.brands,
    },
    {
      label: t.directory.generics,
      count: stats.generics,
    },
    {
      label: t.catalog.totalMedicines,
      count: stats.medicines,
    },
  ];

  return (
    <div>
      <PageHeader
        title={name}
        description={t.directory.medicineCount.replace(
          "{count}",
          stats.medicines.toLocaleString("en-US"),
        )}
        actions={
          <BackLink
            href="/directory/companies"
            label={t.directory.backToCompanies}
            className="mb-0"
          />
        }
      />

      <div className="mb-4 grid gap-3 grid-cols-3">
        {statCards.map((stat) => (
          <Card key={stat.label}>
            <CardContent className="p-3 sm:p-4">
              <p className="text-xs text-muted-foreground">{stat.label}</p>
              <p className="mt-1 text-xl font-bold sm:text-2xl">
                {stat.count.toLocaleString("en-US")}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>

      <h2 className="mb-3 text-sm font-medium text-muted-foreground">
        {t.directory.brands}
      </h2>
      {rows.length === 0 ? (
        <Card>
          <p className="px-4 py-6 text-sm text-muted-foreground">
            {t.directory.noBrands}
          </p>
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <ul className="divide-y">
            {rows.map((row) => (
              <li key={row.brand_name}>
                <DirectoryListRow
                  href={`/directory/brands/${encodeURIComponent(row.brand_name)}`}
                  icon={<Pill className="size-5" aria-hidden="true" />}
                  title={row.brand_name}
                  subtitle={[
                    row.generic_name,
                    systemLabel(row.system as CatalogSystem),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                  value={t.directory.variantCount.replace(
                    "{count}",
                    String(row.variants),
                  )}
                />
              </li>
            ))}
          </ul>
        </Card>
      )}

      <DirectoryPagination
        baseHref={`/directory/companies/${encodeURIComponent(name)}`}
        page={page}
        totalPages={totalPages}
      />

      <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
        {t.catalog.attribution}
      </p>
    </div>
  );
}
