import Link from "next/link";
import { notFound } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { DirectoryPagination } from "@/components/directory/pagination";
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
          <Button variant="secondary" asChild>
            <Link href="/directory/companies">
              {t.directory.backToCompanies}
            </Link>
          </Button>
        }
      />

      <div className="mb-6 grid gap-4 grid-cols-3">
        {statCards.map((stat) => (
          <Card key={stat.label}>
            <CardContent className="pt-6">
              <p className="text-xs text-muted-foreground">{stat.label}</p>
              <p className="mt-1 text-2xl font-bold">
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
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b text-muted-foreground">
                  <th scope="col" className="px-4 py-3 font-medium">
                    {t.inventory.brandName}
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    {t.inventory.genericName}
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    {t.catalog.system}
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    {t.directory.variants}
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.brand_name} className="border-b last:border-0">
                    <td className="px-4 py-3">
                      <Link
                        href={`/directory/brands/${encodeURIComponent(row.brand_name)}`}
                        className="font-medium text-brand-700 hover:underline"
                      >
                        {row.brand_name}
                      </Link>
                    </td>
                    <td className="px-4 py-3">
                      {row.generic_name ? (
                        <Link
                          href={`/directory/generics/${encodeURIComponent(row.generic_name)}`}
                          className="text-brand-700 hover:underline"
                        >
                          {row.generic_name}
                        </Link>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {systemLabel(row.system as CatalogSystem)}
                    </td>
                    <td className="px-4 py-3">
                      {t.directory.variantCount.replace(
                        "{count}",
                        String(row.variants),
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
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
