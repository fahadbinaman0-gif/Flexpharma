import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getServerDictionary } from "@/lib/i18n/server";

/**
 * Previous / Next pager for the directory browse lists. The page
 * count comes from the RPC's total_count, so the pager never needs
 * a second query. A single page renders nothing.
 */
export async function DirectoryPagination({
  baseHref,
  page,
  totalPages,
  extraParams,
}: {
  baseHref: string;
  page: number;
  totalPages: number;
  extraParams?: Record<string, string>;
}) {
  const t = await getServerDictionary();
  if (totalPages <= 1) return null;
  const hrefFor = (target: number): string => {
    const params = new URLSearchParams(extraParams ?? {});
    if (target <= 1) {
      params.delete("page");
    } else {
      params.set("page", String(target));
    }
    const query = params.toString();
    return query === "" ? baseHref : `${baseHref}?${query}`;
  };

  return (
    <div className="mt-4 flex items-center justify-between gap-2">
      {page > 1 ? (
        <Button variant="secondary" asChild>
          <Link href={hrefFor(page - 1)}>
            <ChevronLeft className="size-4" aria-hidden="true" />{" "}
            {t.directory.previousPage}
          </Link>
        </Button>
      ) : (
        <span />
      )}
      <span className="text-sm text-muted-foreground">
        {page} / {totalPages}
      </span>
      {page < totalPages ? (
        <Button variant="secondary" asChild>
          <Link href={hrefFor(page + 1)}>
            {t.directory.nextPage}{" "}
            <ChevronRight className="size-4" aria-hidden="true" />
          </Link>
        </Button>
      ) : (
        <span />
      )}
    </div>
  );
}
