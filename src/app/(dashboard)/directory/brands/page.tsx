import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/layout/page-header";
import { BackLink } from "@/components/layout/back-link";
import { LetterNav } from "@/components/directory/letter-nav";
import { DirectoryPagination } from "@/components/directory/pagination";
import {
  DIRECTORY_PAGE_SIZE,
  directoryPage,
  listDirectoryBrands,
  normalizeDirectoryLetter,
} from "@/lib/server/directory";
import { getServerDictionary } from "@/lib/i18n/server";
import type { MedicineCatalogRow } from "@/lib/supabase/database.types";

type CatalogSystem = MedicineCatalogRow["system"];

const SYSTEMS: CatalogSystem[] = [
  "allopathic",
  "ayurvedic",
  "herbal",
  "homeopathic_biochemic",
  "unani",
];

/**
 * Brands A–Z (MedEx "Brand Names"): one row per brand with its
 * generic and how many variants it has. Letter pills, a text search
 * and system pills filter the same list; a row opens the brand page
 * with every strength and form. The form filter comes from the
 * dosage-forms list; the manufacturer filter from a company page.
 */
export default async function DirectoryBrandsPage({
  searchParams,
}: {
  searchParams?: Promise<{
    letter?: string;
    q?: string;
    system?: string;
    manufacturer?: string;
    form?: string;
    page?: string;
  }>;
}) {
  const params = (await searchParams) ?? {};
  const letter = normalizeDirectoryLetter(params.letter);
  const q = params.q ?? "";
  const system = SYSTEMS.includes(params.system as CatalogSystem)
    ? (params.system as CatalogSystem)
    : null;
  const manufacturer = params.manufacturer ?? null;
  const form = params.form ?? null;
  const page = directoryPage(params.page);
  const { rows, total } = await listDirectoryBrands({
    letter,
    q,
    system,
    manufacturer,
    form,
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

  const extraParams: Record<string, string> = {};
  if (q !== "") extraParams.q = q;
  if (system) extraParams.system = system;
  if (manufacturer) extraParams.manufacturer = manufacturer;
  if (form) extraParams.form = form;

  const systemHref = (value: CatalogSystem | null): string => {
    const query = new URLSearchParams(extraParams);
    if (value === null) {
      query.delete("system");
    } else {
      query.set("system", value);
    }
    query.delete("page");
    if (letter) query.set("letter", letter);
    const text = query.toString();
    return text === "" ? "/directory/brands" : `/directory/brands?${text}`;
  };
  const pillClass = (active: boolean) =>
    active
      ? "rounded-full border border-brand-800 bg-gradient-to-b from-brand-500 via-brand-600 to-brand-800 px-3 py-1 text-sm font-medium text-white shadow-md shadow-brand-900/25 ring-1 ring-inset ring-white/25"
      : "rounded-full border border-brand-200 bg-white px-3 py-1 text-sm text-brand-800 shadow-sm hover:bg-brand-50 hover:shadow dark:bg-brand-950";

  return (
    <div>
      <PageHeader
        title={t.directory.brands}
        description={
          total > 0
            ? t.directory.brandCount.replace(
                "{count}",
                total.toLocaleString("en-US"),
              )
            : undefined
        }
        actions={
          <BackLink
            href="/directory"
            label={t.directory.backToDirectory}
            className="mb-0"
          />
        }
      />

      <form method="get" className="mb-4 flex gap-2">
        {letter ? <input type="hidden" name="letter" value={letter} /> : null}
        {system ? <input type="hidden" name="system" value={system} /> : null}
        {manufacturer ? (
          <input type="hidden" name="manufacturer" value={manufacturer} />
        ) : null}
        {form ? <input type="hidden" name="form" value={form} /> : null}
        <Input
          type="search"
          name="q"
          defaultValue={q}
          placeholder={t.directory.searchBrandsPlaceholder}
          aria-label={t.directory.searchBrandsPlaceholder}
        />
        <Button type="submit" variant="secondary">
          {t.common.search}
        </Button>
      </form>

      <LetterNav
        baseHref="/directory/brands"
        letter={letter}
        extraParams={extraParams}
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <span className="text-sm text-muted-foreground">
          {t.catalog.filterBySystem}
        </span>
        <Link href={systemHref(null)} className={pillClass(system === null)}>
          {t.catalog.all}
        </Link>
        {SYSTEMS.map((s) => (
          <Link
            key={s}
            href={systemHref(s)}
            className={pillClass(system === s)}
          >
            {systemLabel(s)}
          </Link>
        ))}
      </div>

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
        baseHref="/directory/brands"
        page={page}
        totalPages={totalPages}
        extraParams={{
          ...extraParams,
          ...(letter ? { letter } : {}),
        }}
      />
    </div>
  );
}
