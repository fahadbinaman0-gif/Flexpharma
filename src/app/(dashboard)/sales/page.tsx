import Link from "next/link";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/layout/page-header";
import { SalesLiveSearch } from "@/components/sales/sales-live-search";
import { findBelowCostSaleIds, listSales } from "@/lib/server/sales";
import {
  getActiveMembershipForUser,
  getCurrentRole,
} from "@/lib/server/membership";
import { canPerformForOrg } from "@/lib/server/module-access";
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
  // Read-time below-cost flag (no new column): the sale's items
  // against their batches' purchase prices, in two queries total.
  // Cost visibility (Feature 8): computed only for the Owner —
  // for everyone else no flag is ever sent to the list, so no
  // below-cost badge can appear (or leak through page data).
  const [role, membership] = await Promise.all([
    getCurrentRole(),
    getActiveMembershipForUser(),
  ]);
  const canViewCost = membership
    ? await canPerformForOrg(membership.organization_id, role, "cost.view")
    : false;
  const belowCostSaleIds = canViewCost
    ? await findBelowCostSaleIds(sales)
    : new Set<string>();
  const t = await getServerDictionary();

  return (
    <div>
      <PageHeader
        title={t.pages.sales.title}
        description={t.pages.sales.description}
        actions={
          <Button asChild className="w-full sm:w-auto">
            <Link href="/pos">
              <Plus className="size-4" aria-hidden="true" /> {t.sales.newSale}
            </Link>
          </Button>
        }
      />

      <SalesLiveSearch
        initialSales={sales}
        initialQuery={q}
        belowCostSaleIds={[...belowCostSaleIds]}
      />
    </div>
  );
}
