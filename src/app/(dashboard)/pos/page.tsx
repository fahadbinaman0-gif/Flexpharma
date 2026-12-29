import Link from "next/link";
import { Receipt } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PosScreen } from "@/components/sales/pos-screen";
import { listPrimaryMedicinesAction } from "@/lib/server/catalog-actions";
import { listBranches, listMedicines } from "@/lib/server/inventory";
import {
  listRecentlySoldMedicineIds,
  listSellableMedicines,
  listTodaySales,
} from "@/lib/server/sales";
import { getActiveMembershipForUser, getCurrentRole } from "@/lib/server/membership";
import { canPerform } from "@/lib/server/permissions";
import { canPerformForOrg } from "@/lib/server/module-access";
import { formatBDT } from "@/lib/money";
import { getServerDictionary } from "@/lib/i18n/server";

/**
 * POS (Phase 5, baki added in Phase 16). The counter screen: search,
 * cart, payment, complete sale. Walk-in sales take full payment; a
 * picked customer may pay part now and owe the rest. Totals are
 * shown for the counter and recomputed by the database at the sale.
 */
export default async function PosPage({
  searchParams,
}: {
  searchParams?: Promise<{ primary?: string; branch?: string }>;
}) {
  const params = (await searchParams) ?? {};
  // Cost visibility (Feature 8): only the Owner's payload carries
  // the FEFO batch purchase prices — everyone else gets the list
  // with the cost stripped server-side, so the below-cost warning
  // can only be computed on the client for the Owner. Staff and
  // Manager get the same warning from the server check action
  // instead (a boolean, no amounts — see PosScreen).
  const role = await getCurrentRole();
  const canViewCost = canPerform(role, "cost.view");
  const membership = await getActiveMembershipForUser();
  const branches = await listBranches();
  // Branch-scoped counter (Area C1): stock/price/tiers are the
  // selected branch's only, matching the branch-strict RPC.
  // ?branch= carries the switch; unknown ids fall back to default.
  const selectedBranch =
    branches.find((b) => b.id === params.branch) ??
    branches.find((b) => b.is_default) ??
    branches[0];
  const [sellable, todaySales, medicines, primaryMedicines, recentMedicineIds] =
    await Promise.all([
      listSellableMedicines({
        includeCost: canViewCost,
        branchId: selectedBranch?.id,
      }),
      listTodaySales(),
      listMedicines(),
      listPrimaryMedicinesAction(),
      // Default list leads with the 3 most recently sold (owner,
      // 2026-12-12); empty for a pharmacy that has sold nothing.
      listRecentlySoldMedicineIds(),
    ]);
  // The counter list shows the pharmacy's own medicines with no
  // sellable stock as "0 in stock" rows: a medicine whose batches
  // all expired or ran out is still in the pharmacy, it just has
  // nothing to sell right now.
  const sellableIds = new Set(sellable.map((s) => s.medicine.id));
  const outOfStock = medicines
    .filter((m) => !sellableIds.has(m.id))
    .slice(0, 8);
  // The Add medicine button on the counter needs the Owner's
  // Medicines switch for this role — staff whose switch is ON can
  // add from the catalog, staff whose switch is OFF see no button.
  // The pencil button beside a medicine needs the same switch for
  // the medicine's details, and the Inventory switch for its batch
  // prices.
  const canAddMedicine = membership
    ? await canPerformForOrg(
        membership.organization_id,
        membership.role,
        "medicines.manage",
      )
    : false;
  const canEditMedicine = canAddMedicine;
  const canEditPrices = membership
    ? await canPerformForOrg(
        membership.organization_id,
        membership.role,
        "inventory.manage",
      )
    : false;
  // The one-tap Add to stock needs the same Inventory switch.
  const canAddStock = canEditPrices;
  const t = await getServerDictionary();
  const todayTotal = todaySales.reduce(
    (sum, sale) => sum + Number(sale.total),
    0,
  );

  return (
    <div>
      {/* Clean counter (owner, 2026-12-12): no description paragraph,
          no big heading — title, today's badge and All sales in one
          compact row so search is the first thing on a phone. */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <h1 className="text-xl font-bold tracking-tight text-foreground">
          {t.pages.pos.title}
        </h1>
        {todaySales.length > 0 ? (
          <Badge
            variant="secondary"
            className="gap-1.5 border-brand-200 bg-brand-50 py-1 text-xs font-semibold text-brand-800"
          >
            <Receipt className="size-3.5" aria-hidden="true" />
            {todaySales.length === 1
              ? t.pos.todayOne.replace("{amount}", formatBDT(todayTotal))
              : t.pos.todayMany
                  .replace("{count}", String(todaySales.length))
                  .replace("{amount}", formatBDT(todayTotal))}
          </Badge>
        ) : null}
        <Button variant="outline" size="sm" className="ml-auto" asChild>
          <Link href="/sales">
            <Receipt aria-hidden="true" />
            {t.pos.allSales}
          </Link>
        </Button>
      </div>
      {branches.length === 0 || sellable.length === 0 ? (
        <Card className="mb-4">
          <CardContent className="pt-6 text-sm leading-relaxed text-muted-foreground">
            {sellable.length === 0 ? (
              <>
                {t.pos.noSellableStockStart}{" "}
                <Link href="/medicines" className="font-medium text-brand-700 hover:underline">
                  {t.nav.medicines}
                </Link>{" "}
                {t.pos.noSellableStockEnd}
              </>
            ) : (
              t.pos.noBranch
            )}
          </CardContent>
        </Card>
      ) : null}
      <PosScreen
        organizationId={membership?.organization_id ?? ""}
        initialBranchId={selectedBranch?.id}
        branches={branches}
        sellable={sellable}
        recentMedicineIds={recentMedicineIds}
        outOfStock={outOfStock}
        primaryMedicines={primaryMedicines}
        canAddMedicine={canAddMedicine}
        canEditMedicine={canEditMedicine}
        canEditPrices={canEditPrices}
        canAddStock={canAddStock}
        canViewCost={canViewCost}
        initialPrimaryOpen={params.primary === "1"}
      />
    </div>
  );
}
