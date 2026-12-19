import Link from "next/link";
import { PageHeader } from "@/components/layout/page-header";
import { AdminPharmacyList } from "@/components/admin/admin-pharmacy-list";
import {
  annotateSubscriptions,
  listPharmacies,
  listSubscriptions,
} from "@/lib/server/platform-admin";

/**
 * Developer Panel — pharmacy list (professional pass, owner
 * 2026-12-19). Card rows with search + state filters; plan, status
 * and grace/locked state come from the subscriptions list.
 */
export default async function AdminPharmaciesPage() {
  const [pharmacies, subscriptions] = await Promise.all([
    listPharmacies(),
    listSubscriptions(),
  ]);
  const subscriptionByOrg = new Map(
    annotateSubscriptions(subscriptions).map((row) => [
      row.organization_id,
      row,
    ]),
  );
  const rows = pharmacies.map((pharmacy) => {
    const sub = subscriptionByOrg.get(pharmacy.organization_id);
    return {
      ...pharmacy,
      plan: sub?.plan ?? null,
      displayState: sub?.displayState ?? ("none" as const),
      daysLeft: sub?.daysLeft ?? null,
      searchText: [
        pharmacy.pharmacy_name,
        pharmacy.owner_name ?? "",
        pharmacy.owner_email ?? "",
        pharmacy.phone,
        pharmacy.address ?? "",
      ].join(" "),
    };
  });
  return (
    <div>
      <PageHeader
        title="Pharmacies"
        description={`${pharmacies.length} ${pharmacies.length === 1 ? "pharmacy" : "pharmacies"} on the platform.`}
      />
      <AdminPharmacyList rows={rows} />
      <p className="mt-4 text-sm text-muted-foreground">
        Payments and end dates live on{" "}
        <Link
          href="/admin/subscriptions"
          className="font-medium text-brand-700 hover:underline"
        >
          Subscriptions
        </Link>
        .
      </p>
    </div>
  );
}
