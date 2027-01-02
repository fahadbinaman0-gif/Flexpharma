import { Building2, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/layout/page-header";
import { BackLink } from "@/components/layout/back-link";
import { LetterNav } from "@/components/directory/letter-nav";
import { DirectoryListRow } from "@/components/directory/catalog-medicine-row";
import { shortCompanyName } from "@/lib/medicine-labels";
import { DirectoryPagination } from "@/components/directory/pagination";
import {
  DIRECTORY_PAGE_SIZE,
  directoryPage,
  listDirectoryCompanies,
  normalizeDirectoryLetter,
} from "@/lib/server/directory";
import { getServerDictionary } from "@/lib/i18n/server";

/**
 * Companies A–Z (MedEx "Pharmaceutical Companies"): one row per
 * manufacturer with how many brands and generics it makes. Letter
 * pills and a text search filter the list; a row opens the company
 * page with its brands.
 */
export default async function DirectoryCompaniesPage({
  searchParams,
}: {
  searchParams?: Promise<{
    letter?: string;
    q?: string;
    page?: string;
  }>;
}) {
  const params = (await searchParams) ?? {};
  const letter = normalizeDirectoryLetter(params.letter);
  const q = params.q ?? "";
  const page = directoryPage(params.page);
  const { rows, total } = await listDirectoryCompanies({
    letter,
    q,
    page,
  });
  const totalPages = Math.max(1, Math.ceil(total / DIRECTORY_PAGE_SIZE));
  const t = await getServerDictionary();
  const extraParams: Record<string, string> = {};
  if (q !== "") extraParams.q = q;

  return (
    <div>
      <PageHeader
        title={t.directory.companies}
        description={
          total > 0
            ? t.directory.companyCount.replace(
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
        <div className="relative min-w-0 flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            name="q"
            defaultValue={q}
            placeholder={t.directory.searchCompaniesPlaceholder}
            aria-label={t.directory.searchCompaniesPlaceholder}
            className="h-11 pl-9"
          />
        </div>
        <Button type="submit" variant="secondary">
          {t.common.search}
        </Button>
      </form>

      <LetterNav
        baseHref="/directory/companies"
        letter={letter}
        extraParams={extraParams}
      />

      {rows.length === 0 ? (
        <Card>
          <p className="px-4 py-6 text-sm text-muted-foreground">
            {t.directory.noCompanies}
          </p>
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <ul className="divide-y">
            {rows.map((row) => (
              <li key={row.manufacturer}>
                <DirectoryListRow
                  href={`/directory/companies/${encodeURIComponent(row.manufacturer)}`}
                  icon={<Building2 className="size-5" aria-hidden="true" />}
                  title={shortCompanyName(row.manufacturer) ?? row.manufacturer}
                  subtitle={`${t.directory.brandCount.replace("{count}", String(row.brands))} · ${t.directory.genericCount.replace("{count}", String(row.generics))}`}
                />
              </li>
            ))}
          </ul>
        </Card>
      )}

      <DirectoryPagination
        baseHref="/directory/companies"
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
