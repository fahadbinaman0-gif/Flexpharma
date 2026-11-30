import { connection } from "next/server";
import { redirect } from "next/navigation";
import Link from "next/link";
import { AppShell } from "@/components/layout/app-shell";
import { SubscriptionSection } from "@/components/subscriptions/subscription-section";
import {
  getActiveMembershipForUser,
  getCurrentUser,
} from "@/lib/server/membership";
import { getMySubscription } from "@/lib/server/subscriptions";
import { subscriptionEnforcement } from "@/lib/subscriptions/plans";
import { formatDateBD } from "@/lib/dates";

/**
 * Dashboard layout guard (defense in depth — the proxy in src/proxy.ts
 * already redirects unauthenticated users, but layouts re-check so a
 * request that slips past the proxy still cannot see any pharmacy data).
 *
 * - Not signed in            → /login
 * - Signed in, no pharmacy   → /create-pharmacy
 * - Signed in + member       → app shell, with the user's email for the top bar
 *
 * Subscription enforcement (Phase 8, user decision 2026-11-29: warn
 * first, 7-day grace, then lock):
 * - Trial / active           → normal app.
 * - Past the end date        → a warning banner above every page for
 *   7 days; the app keeps working.
 * - Grace over               → the app locks: every dashboard page shows
 *   the lock screen instead of its content. Owners see the payment
 *   form here (submitting a payment is the way back in); staff and
 *   managers are told to ask the owner to renew. Nothing is deleted
 *   and the platform admin panel (/admin) is not locked — the admin
 *   still has to verify payments.
 * Write Server Actions enforce the same lock with
 * requireUsableSubscription(), so a locked pharmacy cannot keep
 * operating through a direct action call.
 *
 * `await connection()` stops build-time static prerendering (the Cache
 * Components way — `dynamic = "force-dynamic"` is not allowed here):
 * the guard reads the session cookie, so it must run on every request.
 * `instant = false` allows this blocking guard route (the redirect
 * decision must resolve before the page renders).
 */
export const instant = false;

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await connection();
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const membership = await getActiveMembershipForUser();
  if (!membership) redirect("/create-pharmacy");
  const subscription = await getMySubscription();
  const enforcement = subscriptionEnforcement(subscription, new Date());
  const endDate =
    subscription?.status === "trial"
      ? subscription.trial_ends_at
      : subscription?.current_period_end;
  const isOwner = membership.role === "owner";

  if (enforcement.state === "locked") {
    return (
      <AppShell userEmail={user.email}>
        <div className="mx-auto max-w-3xl">
          <h1 className="text-2xl font-bold tracking-tight">
            Your subscription has expired
          </h1>
          <p className="mt-3 leading-relaxed text-muted-foreground">
            {endDate
              ? `Your plan ended on ${formatDateBD(endDate)} and the 7-day grace period has passed, so the app is locked. `
              : "Your subscription has expired, so the app is locked. "}
            Your data is safe — nothing has been deleted. Renew the plan
            to keep using the app.
          </p>
          {isOwner ? (
            <div className="mt-8">
              <SubscriptionSection />
            </div>
          ) : (
            <p className="mt-6 leading-relaxed text-muted-foreground">
              Ask your pharmacy owner to renew the plan from Settings.
            </p>
          )}
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell userEmail={user.email}>
      {enforcement.state === "grace" && endDate ? (
        <div
          role="alert"
          className="mb-6 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm leading-relaxed text-amber-900"
        >
          Your plan ended on {formatDateBD(endDate)}. You have{" "}
          {enforcement.graceDaysLeft}{" "}
          {enforcement.graceDaysLeft === 1 ? "day" : "days"} left to renew
          — after that the app will lock.{" "}
          {isOwner ? (
            <Link href="/settings" className="font-medium underline">
              Renew from Settings
            </Link>
          ) : (
            "Ask your pharmacy owner to renew."
          )}
        </div>
      ) : null}
      {children}
    </AppShell>
  );
}
