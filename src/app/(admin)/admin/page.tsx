import { getCurrentUser } from "@/lib/server/membership";
import {
  annotateSubscriptions,
  getPlatformOverview,
  listPharmacies,
  listSubscriptionPayments,
  listSubscriptions,
  listTrialsEndingSoon,
} from "@/lib/server/platform-admin";
import {
  ageDays,
  monthlyBuckets,
  planDistribution,
} from "@/lib/admin/display";
import { AdminOverview } from "@/components/admin/admin-overview";

/**
 * Developer Panel home — professional overview (owner 2026-12-19).
 *
 * Real platform-wide numbers only: totals from platform_overview(),
 * subscription states (trial / active / grace / locked) from
 * list_subscriptions() + the enforcement rule, pending payments and
 * verified revenue from list_subscription_payments(), trials ending
 * soon from listTrialsEndingSoon(). Nothing invented.
 *
 * Three round trips only: overview, subscriptions, ALL payments
 * (one call, split by status below). The trials list reuses the
 * subscription rows already fetched here.
 */
export default async function AdminHomePage() {
  const [user, overview, subscriptions, allPayments, pharmacies] =
    await Promise.all([
      getCurrentUser(),
      getPlatformOverview(),
      listSubscriptions(),
      listSubscriptionPayments(),
      listPharmacies(),
    ]);
  const pendingPayments = allPayments.filter(
    (p) => p.status === "pending",
  );
  const verifiedPayments = allPayments.filter(
    (p) => p.status === "verified",
  );
  const trialsEndingSoon = await listTrialsEndingSoon(subscriptions);
  const annotated = annotateSubscriptions(subscriptions);

  const trialCount = annotated.filter(
    (s) => s.displayState === "trial",
  ).length;
  const activeCount = annotated.filter(
    (s) => s.displayState === "active",
  ).length;
  const graceCount = annotated.filter(
    (s) => s.displayState === "grace",
  ).length;
  const lockedCount = annotated.filter(
    (s) => s.displayState === "locked",
  ).length;
  const verifiedRevenue = verifiedPayments.reduce(
    (sum, payment) => sum + Number(payment.amount),
    0,
  );

  return (
    <AdminOverview
      email={user?.email ?? null}
      totalPharmacies={overview.total_pharmacies}
      totalUsers={overview.total_users}
      trialCount={trialCount}
      activeCount={activeCount}
      graceCount={graceCount}
      lockedCount={lockedCount}
      pendingPayments={pendingPayments.map((payment) => ({
        ...payment,
        ageDays: ageDays(payment.created_at, new Date()),
      }))}
      verifiedRevenue={verifiedRevenue}
      trialsEndingSoon={trialsEndingSoon}
      planDistribution={planDistribution(
        subscriptions.map((row) => row.plan),
      )}
      signupsByMonth={monthlyBuckets(
        pharmacies.map((row) => ({ date: row.created_at, value: 1 })),
        new Date(),
      )}
      revenueByMonth={monthlyBuckets(
        verifiedPayments.map((row) => ({
          date: row.created_at,
          value: Number(row.amount),
        })),
        new Date(),
      )}
      recentPharmacies={[...pharmacies]
        .sort((a, b) => b.created_at.localeCompare(a.created_at))
        .slice(0, 5)}
    />
  );
}
