import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { getCurrentUser } from "@/lib/server/membership";
import { getPlatformOverview } from "@/lib/server/platform-admin";

/**
 * Developer Panel home — Step 2 overview.
 *
 * Shows real platform-wide totals from platform_overview() (migration
 * 0003). Reaching this page already proves the signed-in user is a
 * platform admin; the function re-checks that in the database.
 *
 * Subscription details live on the Subscriptions page (Step 4).
 */
export default async function AdminHomePage() {
  const [user, overview] = await Promise.all([
    getCurrentUser(),
    getPlatformOverview(),
  ]);
  const stats = [
    {
      label: "Pharmacies",
      value: overview.total_pharmacies,
      note: "Pharmacy organisations on the platform",
    },
    {
      label: "Branches",
      value: overview.total_branches,
      note: "Branches across all pharmacies",
    },
    {
      label: "Users",
      value: overview.total_users,
      note: "Signed-up accounts (includes test accounts)",
    },
    {
      label: "Memberships",
      value: overview.total_memberships,
      note: "Pharmacy memberships, all roles and statuses",
    },
  ];
  return (
    <div>
      <PageHeader
        title="Developer Panel"
        description="Platform administration for PharmacyOS BD. You are signed in as a platform administrator."
      />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((stat) => (
          <Card key={stat.label}>
            <CardHeader>
              <CardTitle>{stat.label}</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-bold tracking-tight">
                {stat.value}
              </p>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                {stat.note}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>
      <Card className="mt-4">
        <CardContent className="space-y-2 pt-6 text-sm leading-relaxed text-muted-foreground">
          <p>
            Signed in as{" "}
            <span className="font-medium text-foreground">
              {user?.email ?? "unknown"}
            </span>
            .
          </p>
          <p>
            Plans, trial status and manual payments live on the{" "}
            <Link href="/admin/subscriptions" className="font-medium text-brand-700 hover:underline">
              Subscriptions
            </Link>{" "}
            page.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
