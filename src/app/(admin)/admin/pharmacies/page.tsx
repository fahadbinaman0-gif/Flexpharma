import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { formatDateBD } from "@/lib/dates";
import {
  listPharmacies,
  listSubscriptions,
} from "@/lib/server/platform-admin";

/** Status badge colour: trial is neutral, active is green, the rest are red. */
function statusVariant(
  status: string | null,
): "default" | "secondary" | "destructive" {
  if (status === "active") return "default";
  if (status === "trial") return "secondary";
  return "destructive";
}

/**
 * Developer Panel — pharmacy list (Step 3).
 *
 * Every pharmacy on the platform with its owner and size, from
 * list_pharmacies() (migration 0004). Plan and subscription status
 * live on the Subscriptions page (Step 4).
 */
export default async function AdminPharmaciesPage() {
  const [pharmacies, subscriptions] = await Promise.all([
    listPharmacies(),
    listSubscriptions(),
  ]);
  // Plan and status come from the subscriptions list (Step 4 data);
  // the pharmacy list itself (Step 3) never carried them.
  const subscriptionByOrg = new Map(
    subscriptions.map((row) => [row.organization_id, row]),
  );
  return (
    <div>
      <PageHeader
        title="Pharmacies"
        description={`${pharmacies.length} ${pharmacies.length === 1 ? "pharmacy" : "pharmacies"} on the platform.`}
      />
      {pharmacies.length === 0 ? (
        <Card>
          <CardContent className="pt-6 text-sm leading-relaxed text-muted-foreground">
            No pharmacies yet. A pharmacy appears here once its owner
            registers and completes onboarding.
          </CardContent>
        </Card>
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b text-muted-foreground">
                  <th scope="col" className="px-4 py-3 font-medium">
                    Pharmacy
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Owner
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Plan
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Status
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Phone
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Branches
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Members
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Created
                  </th>
                </tr>
              </thead>
              <tbody>
                {pharmacies.map((pharmacy) => {
                  const sub = subscriptionByOrg.get(
                    pharmacy.organization_id,
                  );
                  return (
                    <tr
                      key={pharmacy.organization_id}
                      className="border-b last:border-0"
                    >
                      <td className="px-4 py-3">
                        <span className="font-medium text-foreground">
                          {pharmacy.pharmacy_name}
                        </span>
                        {pharmacy.address ? (
                          <span className="block text-xs text-muted-foreground">
                            {pharmacy.address}
                          </span>
                        ) : null}
                      </td>
                      <td className="px-4 py-3">
                        {pharmacy.owner_name ?? "—"}
                        {pharmacy.owner_email ? (
                          <span className="block text-xs text-muted-foreground">
                            {pharmacy.owner_email}
                          </span>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 capitalize">
                        {sub?.plan ?? "—"}
                      </td>
                      <td className="px-4 py-3">
                        {sub?.status ? (
                          <Badge variant={statusVariant(sub.status)}>
                            {sub.status}
                          </Badge>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="px-4 py-3">{pharmacy.phone}</td>
                    <td className="px-4 py-3">{pharmacy.branch_count}</td>
                    <td className="px-4 py-3">{pharmacy.member_count}</td>
                    <td className="px-4 py-3">
                      {formatDateBD(pharmacy.created_at)}
                    </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}
      <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
        Plan and subscription status live on the{" "}
        <Link href="/admin/subscriptions" className="font-medium text-brand-700 hover:underline">
          Subscriptions
        </Link>{" "}
        page.
      </p>
    </div>
  );
}
