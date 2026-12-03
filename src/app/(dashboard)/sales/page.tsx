import Link from "next/link";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/layout/page-header";
import { SalesLiveSearch } from "@/components/sales/sales-live-search";
import { listSales } from "@/lib/server/sales";
import { getServerDictionary } from "@/lib/i18n/server";

/**
 * Sales list (Phase 5). Every completed or returned sale, newest
 * first. A sale is never edited or deleted — only reversed as a whole
 * from its detail page. Searching (invoice, customer, phone) filters
 * the already-loaded list in the browser — see SalesLiveSearch.
 */
export default async function SalesPage({
  searchParams,
}: {
  searchParams?: Promise<{ q?: string }>;
}) {
  const params = (await searchParams) ?? {};
  const q = params.q ?? "";
  const sales = await listSales();
  const t = await getServerDictionary();

  return (
    <div>
      <PageHeader
        title={t.pages.sales.title}
        description={t.pages.sales.description}
        actions={
          <Button asChild>
            <Link href="/pos">
              <Plus className="size-4" aria-hidden="true" /> {t.sales.newSale}
            </Link>
          </Button>
        }
      />

      <SalesLiveSearch initialSales={sales} initialQuery={q} />
    </div>
  );
}
