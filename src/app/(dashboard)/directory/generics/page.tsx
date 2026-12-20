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
  listDirectoryGenerics,
  normalizeDirectoryLetter,
} from "@/lib/server/directory";
import { getServerDictionary } from "@/lib/i18n/server";

/**
 * Generics A–Z (MedEx "Generics"): one row per generic with how
 * many brands carry it. Letter pills and a text search filter the
 * list; a row opens the generic page with every brand of it.
 */
export default async function DirectoryGenericsPage({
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
  const { rows, total } = await listDirectoryGenerics({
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
        title={t.directory.generics}
        description={
          total > 0
            ? t.directory.genericCount.replace(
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
        <Input
          type="search"
          name="q"
          defaultValue={q}
          placeholder={t.directory.searchGenericsPlaceholder}
          aria-label={t.directory.searchGenericsPlaceholder}
        />
        <Button type="submit" variant="secondary">
          {t.common.search}
        </Button>
      </form>

      <LetterNav
        baseHref="/directory/generics"
        letter={letter}
        extraParams={extraParams}
      />

      {rows.length === 0 ? (
        <Card>
          <p className="px-4 py-6 text-sm text-muted-foreground">
            {t.directory.noGenerics}
          </p>
        </Card>
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b text-muted-foreground">
                  <th scope="col" className="px-4 py-3 font-medium">
                    {t.inventory.genericName}
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    {t.directory.brands}
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr
                    key={row.generic_name}
                    className="border-b last:border-0"
                  >
                    <td className="px-4 py-3">
                      <Link
                        href={`/directory/generics/${encodeURIComponent(row.generic_name)}`}
                        className="font-medium text-brand-700 hover:underline"
                      >
                        {row.generic_name}
                      </Link>
                    </td>
                    <td className="px-4 py-3">
                      {t.directory.brandCount.replace(
                        "{count}",
                        String(row.brands),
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
        baseHref="/directory/generics"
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
