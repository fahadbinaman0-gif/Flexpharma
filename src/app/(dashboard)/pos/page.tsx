import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { PosScreen } from "@/components/sales/pos-screen";
import { listBranches } from "@/lib/server/inventory";
import { listSellableMedicines, listTodaySales } from "@/lib/server/sales";
import { getActiveMembershipForUser } from "@/lib/server/membership";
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
  const [branches, sellable, todaySales] = await Promise.all([
    listBranches(),
    listSellableMedicines(),
    listTodaySales(),
  ]);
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
          <Button variant="secondary" asChild>
            <Link href="/sales">{t.pos.allSales}</Link>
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
        <p className="mb-4 text-sm text-muted-foreground">
          {todaySales.length === 1
            ? t.pos.todayOne.replace("{amount}", formatBDT(todayTotal))
            : t.pos.todayMany
                .replace("{count}", String(todaySales.length))
                .replace("{amount}", formatBDT(todayTotal))}
        </p>
      ) : null}
      <PosScreen
        branches={branches}
        sellable={sellable}
        canAddMedicine={canAddMedicine}
        canEditMedicine={canEditMedicine}
        canEditPrices={canEditPrices}
      />
    </div>
  );
}
