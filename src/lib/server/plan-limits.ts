import { createClient } from "@/lib/supabase/server";
import { requireMembership } from "@/lib/server/membership";
import { getMySubscription } from "@/lib/server/subscriptions";
import { PLANS, limitReached } from "@/lib/subscriptions/plans";
import type { SubscriptionPlan } from "@/lib/supabase/database.types";

/**
 * Plan-limit enforcement (server only). The pharmacy's plan comes from
 * its own subscription row — never from the browser. A pharmacy with no
 * subscription row (e.g. created before subscriptions existed) is
 * treated as Starter, the trial plan.
 */
export async function getMyPlan(): Promise<SubscriptionPlan> {
  const subscription = await getMySubscription();
  return subscription?.plan ?? "starter";
}

/**
 * Returns an error message when the pharmacy has reached its plan's
 * medicine limit, otherwise null. Counts active medicines only —
 * deactivated medicines do not count.
 */
export async function checkMedicineLimit(): Promise<string | null> {
  const { organization } = await requireMembership();
  const plan = await getMyPlan();
  const limits = PLANS[plan];
  if (limits.maxMedicines === null) return null;
  const supabase = await createClient();
  const { count, error } = await supabase
    .from("medicines")
    .select("id", { count: "exact", head: true })
    .eq("organization_id", organization.id)
    .eq("is_active", true);
  if (error || count === null) return null;
  if (!limitReached(count, limits.maxMedicines)) return null;
  return (
    `Your ${limits.name} plan allows up to ${limits.maxMedicines} medicines. ` +
    `Upgrade your plan to add more.`
  );
}

export type PlanUsage = {
  users: number | null;
  medicines: number | null;
  branches: number | null;
};

/**
 * Current usage vs plan limits for the Subscription page. Counts
 * match the enforcement checks: active medicines only, memberships
 * active + invited. A failed count is null (row shows limit only) —
 * the page never breaks over a usage number.
 */
export async function getMyPlanUsage(): Promise<PlanUsage> {
  const { organization } = await requireMembership();
  const supabase = await createClient();
  const [users, medicines, branches] = await Promise.all([
    supabase
      .from("memberships")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", organization.id)
      .in("status", ["active", "invited"]),
    supabase
      .from("medicines")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", organization.id)
      .eq("is_active", true),
    supabase
      .from("branches")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", organization.id),
  ]);
  return {
    users: users.error ? null : users.count,
    medicines: medicines.error ? null : medicines.count,
    branches: branches.error ? null : branches.count,
  };
}
