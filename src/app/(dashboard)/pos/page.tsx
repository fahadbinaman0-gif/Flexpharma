import Link from "next/link";
import { Receipt } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { PosScreen } from "@/components/sales/pos-screen";
import { listPrimaryMedicinesAction } from "@/lib/server/catalog-actions";
import { listBranches, listMedicines } from "@/lib/server/inventory";
import { listSellableMedicines, listTodaySales } from "@/lib/server/sales";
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
export default async function PosPage() {
  // Cost visibility (Feature 8): only the Owner's payload carries
  // the FEFO batch purchase prices — everyone else gets the list
  // with the cost stripped server-side, so the below-cost warning
  // can only be computed on the client for the Owner. Staff and
  // Manager get the same warning from the server check action
  // instead (a boolean, no amounts — see PosScreen).
  const role = await getCurrentRole();
  const canViewCost = canPerform(role, "cost.view");
  const [branches, sellable, todaySales, medicines, primaryMedicines] =
    await Promise.all([
      listBranches(),
      listSellableMedicines({ includeCost: canViewCost }),
      listTodaySales(),
      listMedicines(),
      listPrimaryMedicinesAction(),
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
  const membership = await getActiveMembershipForUser();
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
      <PageHeader
        title={t.pages.pos.title}
        description={t.pages.pos.description}
        actions={
          <Button variant="outline" asChild>
            <Link href="/sales">
              <Receipt aria-hidden="true" />
              {t.pos.allSales}
            </Link>
          </Button>
        }
      />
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
      {todaySales.length > 0 ? (
        <div className="mb-4">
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
        </div>
      ) : null}
      <PosScreen
        branches={branches}
        sellable={sellable}
        outOfStock={outOfStock}
        primaryMedicines={primaryMedicines}
        canAddMedicine={canAddMedicine}
        canEditMedicine={canEditMedicine}
        canEditPrices={canEditPrices}
        canAddStock={canAddStock}
        canViewCost={canViewCost}
      />
    </div>
  );
}
