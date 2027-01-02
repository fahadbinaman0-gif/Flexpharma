import Link from "next/link";
import { Pill, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/layout/page-header";
import { BackLink } from "@/components/layout/back-link";
import { LetterNav } from "@/components/directory/letter-nav";
import { DirectoryListRow } from "@/components/directory/catalog-medicine-row";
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
      ? "shrink-0 rounded-full border border-brand-800 bg-gradient-to-b from-brand-500 via-brand-600 to-brand-800 px-3 py-1 text-sm font-medium text-white shadow-md shadow-brand-900/25 ring-1 ring-inset ring-white/25"
      : "shrink-0 rounded-full border border-brand-200 bg-white px-3 py-1 text-sm text-brand-800 shadow-sm hover:bg-brand-50 hover:shadow dark:bg-brand-950";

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
        <div className="relative min-w-0 flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            name="q"
            defaultValue={q}
            placeholder={t.directory.searchBrandsPlaceholder}
            aria-label={t.directory.searchBrandsPlaceholder}
            className="h-11 pl-9"
          />
        </div>
        <Button type="submit" variant="secondary">
          {t.common.search}
        </Button>
      </form>

      <LetterNav
        baseHref="/directory/brands"
        letter={letter}
        extraParams={extraParams}
      />

      <div className="-mx-1 mb-3 flex items-center gap-1.5 overflow-x-auto px-1 pb-1">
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
