import { redirect } from "next/navigation";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { BackLink } from "@/components/layout/back-link";
import { RestockPlanner } from "@/components/purchases/restock-planner";
import { BringAgainList } from "@/components/purchases/bring-again-list";
import { listBringAgain } from "@/lib/server/bring-again";
import { listMedicines } from "@/lib/server/inventory";
import { getRestockPlan } from "@/lib/server/restock";
import { stripCostFromRestockPlan } from "@/lib/restock";
import { listSuppliers } from "@/lib/server/purchases";
import {
  getActiveMembershipForUser,
  getCurrentRole,
} from "@/lib/server/membership";
import { canPerformForOrg } from "@/lib/server/module-access";
import { getServerDictionary } from "@/lib/i18n/server";

/**
 * Restock planner (Purchases). Low-stock medicines grouped by the
 * supplier who last supplied them, with order quantities from real
 * sales. Owner / Manager only — staff are sent back to Purchases.
 * Nothing here creates a purchase on its own: the planner opens the
 * existing purchase form with the draft pre-filled.
 */
export default async function RestockPage() {
  const [role, membership] = await Promise.all([
    getCurrentRole(),
    getActiveMembershipForUser(),
  ]);
  const canManage = membership
    ? await canPerformForOrg(membership.organization_id, role, "purchases.manage")
    : false;
  if (!canManage) redirect("/purchases");
  const [groups, suppliers, bringAgainItems, medicines] = await Promise.all([
    getRestockPlan(),
    listSuppliers(),
    // Empty until migration 0056 is applied — never breaks the page.
    listBringAgain(),
    listMedicines(),
  ]);
  const t = await getServerDictionary();
  // Cost visibility (Feature 8): the planner's estimated unit
  // costs are stripped server-side for roles without cost.view —
  // the plan still suggests quantities, but no cost reaches the
  // browser, and the purchase form it opens gets a 0 price the
  // user fills in from the supplier invoice.
  const canViewCost = membership
    ? await canPerformForOrg(membership.organization_id, role, "cost.view")
    : false;
  const visibleGroups = canViewCost ? groups : stripCostFromRestockPlan(groups);

  return (
    <div>
      <PageHeader
        title={t.purchases.restockPlanner}
        description={t.purchases.restockPlannerDesc}
        actions={
          <BackLink
            href="/purchases"
            label={t.purchases.backToPurchases}
            className="mb-0"
          />
        }
      />
      <p className="mb-4 max-w-prose text-sm leading-relaxed text-muted-foreground">
        {t.purchases.restockRules}
      </p>

      <BringAgainList
        initialItems={bringAgainItems}
        medicines={medicines.map((medicine) => ({
          id: medicine.id,
          brand_name: medicine.brand_name,
          strength: medicine.strength,
          generic_name: medicine.generic_name,
          manufacturer: medicine.manufacturer,
        }))}
        suppliers={suppliers}
      />

      {groups.length === 0 ? (
        <Card>
          <CardContent className="p-4 text-sm leading-relaxed text-muted-foreground">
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
