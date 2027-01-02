import { redirect } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { BackLink } from "@/components/layout/back-link";
import { BringAgainBoard } from "@/components/purchases/bring-again-board";
import { listBringAgain } from "@/lib/server/bring-again";
import { listMedicines } from "@/lib/server/inventory";
import { listSuppliers } from "@/lib/server/purchases";
import {
  getActiveMembershipForUser,
  getCurrentRole,
} from "@/lib/server/membership";
import { canPerformForOrg } from "@/lib/server/module-access";
import { getServerDictionary } from "@/lib/i18n/server";

/**
 * Dedicated "Bring again / আবার আনতে হবে" page (owner request
 * 2027-01-01): the POS button beside Add medicine opens this page.
 * Search the pharmacy's own medicines or write a name by hand, note
 * how many to bring, and read the list back company-wise with
 * serial numbers. Same data as the Restock planner section — one
 * list, two doors. Company comes from each medicine's manufacturer;
 * typed names group under "Unknown company".
 *
 * Counter staff (pos.sell) can open it and add; ticking Brought,
 * qty edit, remove and create-purchase stay purchases.manage,
 * exactly like the RLS policies (migration 0056).
 */
export default async function BringAgainPage() {
  const [role, membership] = await Promise.all([
    getCurrentRole(),
    getActiveMembershipForUser(),
  ]);
  const [canSell, canManage] = membership
    ? await Promise.all([
        canPerformForOrg(membership.organization_id, role, "pos.sell"),
        canPerformForOrg(
          membership.organization_id,
          role,
          "purchases.manage",
        ),
      ])
    : [false, false];
  if (!canSell && !canManage) redirect("/pos");
  const [items, medicines, suppliers, t] = await Promise.all([
    listBringAgain(),
    listMedicines(),
    listSuppliers(),
    getServerDictionary(),
  ]);

  return (
    <div>
      <PageHeader
        title={t.purchases.bringAgainTitle}
        description={t.purchases.bringAgainPageDesc}
        actions={
          <BackLink href="/pos" label={t.sales.backToPos} className="mb-0" />
        }
      />
      <BringAgainBoard
        initialItems={items}
        medicines={medicines.map((medicine) => ({
          id: medicine.id,
          brand_name: medicine.brand_name,
          strength: medicine.strength,
          generic_name: medicine.generic_name,
          manufacturer: medicine.manufacturer,
        }))}
        suppliers={suppliers}
        canManage={canManage}
      />
    </div>
  );
}
