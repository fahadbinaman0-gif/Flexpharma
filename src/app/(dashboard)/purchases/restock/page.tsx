import Link from "next/link";
import { redirect } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { RestockPlanner } from "@/components/purchases/restock-planner";
import { getRestockPlan } from "@/lib/server/restock";
import { stripCostFromRestockPlan } from "@/lib/restock";
import { listSuppliers } from "@/lib/server/purchases";
import { getCurrentRole } from "@/lib/server/membership";
import { canPerform } from "@/lib/server/permissions";
import { getServerDictionary } from "@/lib/i18n/server";

/**
 * Restock planner (Purchases). Low-stock medicines grouped by the
 * supplier who last supplied them, with order quantities from real
 * sales. Owner / Manager only — staff are sent back to Purchases.
 * Nothing here creates a purchase on its own: the planner opens the
 * existing purchase form with the draft pre-filled.
 */
export default async function RestockPage() {
  const role = await getCurrentRole();
  if (!canPerform(role, "purchases.manage")) redirect("/purchases");
  const [groups, suppliers] = await Promise.all([
    getRestockPlan(),
    listSuppliers(),
  ]);
  const t = await getServerDictionary();
  // Cost visibility (Feature 8): the planner's estimated unit
  // costs are stripped server-side for roles without cost.view —
  // the plan still suggests quantities, but no cost reaches the
  // browser, and the purchase form it opens gets a 0 price the
  // user fills in from the supplier invoice.
  const canViewCost = canPerform(role, "cost.view");
  const visibleGroups = canViewCost ? groups : stripCostFromRestockPlan(groups);

  return (
    <div>
      <PageHeader
        title={t.purchases.restockPlanner}
        description={t.purchases.restockPlannerDesc}
        actions={
          <Button variant="secondary" asChild>
            <Link href="/purchases">{t.purchases.backToPurchases}</Link>
          </Button>
        }
      />
      <p className="mb-4 max-w-prose text-sm leading-relaxed text-muted-foreground">
        {t.purchases.restockRules}
      </p>

      {groups.length === 0 ? (
        <Card>
          <CardContent className="pt-6 text-sm leading-relaxed text-muted-foreground">
            {t.purchases.restockEmpty}
          </CardContent>
        </Card>
      ) : (
        <RestockPlanner
          groups={visibleGroups}
          suppliers={suppliers}
          canViewCost={canViewCost}
        />
      )}
    </div>
  );
}
