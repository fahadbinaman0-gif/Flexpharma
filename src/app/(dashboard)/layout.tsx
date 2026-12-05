import { connection } from "next/server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import { AppShell } from "@/components/layout/app-shell";
import { SubscriptionSection } from "@/components/subscriptions/subscription-section";
import {
  getActiveMembershipForUser,
  getCurrentUser,
} from "@/lib/server/membership";
import {
  getModuleAccess,
  resolveModuleAccess,
} from "@/lib/server/module-access";
import { TOGGLEABLE_MODULES } from "@/lib/modules";
import { NAV_ITEMS } from "@/lib/navigation";
import type { Permission } from "@/lib/server/permissions";
import { getMySubscription } from "@/lib/server/subscriptions";
import { getMyProfile, getPharmacyProfile } from "@/lib/server/settings";
import { subscriptionEnforcement } from "@/lib/subscriptions/plans";
import { formatDateBD } from "@/lib/dates";
import { getServerDictionary } from "@/lib/i18n/server";

/**
 * Dashboard layout guard (defense in depth — the proxy in src/proxy.ts
 * already redirects unauthenticated users, but layouts re-check so a
 * request that slips past the proxy still cannot see any pharmacy data).
 *
 * - Not signed in            → /login
 * - Signed in, no pharmacy   → /create-pharmacy
 * - Signed in + member       → app shell, with the pharmacy name for
 *   the top bar (the email stays as the account button's hover title)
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
  // The user and the membership are fetched in parallel: both derive
  // from the session cookie independently (getActiveMembershipForUser
  // calls getCurrentUser internally and returns null when signed out,
  // it never throws), and getCurrentUser() is cached per request, so
  // one navigation costs one Auth round trip here instead of three.
  const [user, membership] = await Promise.all([
    getCurrentUser(),
    getActiveMembershipForUser(),
  ]);
  if (!user) redirect("/login");
  if (!membership) redirect("/create-pharmacy");
  // The pharmacy name for the top bar comes from the same membership,
  // and the signed-in user's photo (if they set one in My account).
  const [profile, myProfile] = await Promise.all([
    getPharmacyProfile(),
    getMyProfile(),
  ]);
  // Subscription + module access are independent reads (both need only
  // the membership above), so they run in parallel instead of one
  // after the other — one less sequential round trip per navigation.
  const [subscription, overrides] = await Promise.all([
    getMySubscription(),
    getModuleAccess(membership.organization_id, membership.role),
  ]);
  const enforcement = subscriptionEnforcement(subscription, new Date());
  const endDate =
    subscription?.status === "trial"
      ? subscription.trial_ends_at
      : subscription?.current_period_end;
  const isOwner = membership.role === "owner";
  const t = await getServerDictionary();

  // Owner-controlled module access (migration 0027): one read serves
  // both the sidebar and the direct-visit gate below. The first path
  // segment maps to a nav item; its permission decides. The Dashboard
  // has no permission, so it is always reachable. A missing
  // x-pathname header (never expected — the proxy sets it) means no
  // gate runs here; server actions still enforce the toggle.
  const allowedPermissions: Permission[] = (
    [
      ...TOGGLEABLE_MODULES,
      "reports.viewAll",
      "staff.manage",
      "settings.manage",
      "subscription.manage",
    ] as Permission[]
  ).filter((p) => resolveModuleAccess(membership.role, p, overrides));
  const pathname = (await headers()).get("x-pathname") ?? "";
  const segment = pathname.split("/").filter(Boolean)[0];
  const target = segment
    ? NAV_ITEMS.find((item) => item.href === `/${segment}`)
    : undefined;
  if (
    target?.permission &&
    !resolveModuleAccess(membership.role, target.permission, overrides)
  ) {
    redirect("/dashboard");
  }

  if (enforcement.state === "locked") {
    return (
      <AppShell
        userEmail={user.email}
        pharmacyName={profile?.name ?? null}
        avatarUrl={myProfile?.avatar_url ?? null}
        allowedPermissions={allowedPermissions}
      >
        <div className="mx-auto max-w-3xl">
          <h1 className="text-2xl font-bold tracking-tight">
            {t.subscription.expiredTitle}
          </h1>
          <p className="mt-3 leading-relaxed text-muted-foreground">
            {endDate
              ? t.subscription.expiredBody.replace(
                  "{date}",
                  formatDateBD(endDate),
                )
              : t.subscription.expiredBodyNoDate}
          </p>
          {isOwner ? (
            <div className="mt-8">
              <SubscriptionSection />
            </div>
          ) : (
            <p className="mt-6 leading-relaxed text-muted-foreground">
              {t.subscription.askOwnerRenewSettings}
            </p>
          )}
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell
      userEmail={user.email}
      pharmacyName={profile?.name ?? null}
      avatarUrl={myProfile?.avatar_url ?? null}
      allowedPermissions={allowedPermissions}
    >
      {enforcement.state === "grace" && endDate ? (
        <div
          role="alert"
          className="mb-6 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm leading-relaxed text-amber-900 shadow-sm dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200"
        >
          {t.subscription.planEnded.replace("{date}", formatDateBD(endDate))}{" "}
          {enforcement.graceDaysLeft === 1
            ? t.subscription.daysLeftOne
            : t.subscription.daysLeftMany.replace(
                "{n}",
                String(enforcement.graceDaysLeft),
              )}{" "}
          {isOwner ? (
            <Link href="/settings" className="font-medium underline">
              {t.subscription.renewFromSettings}
            </Link>
          ) : (
            t.subscription.askOwnerRenew
          )}
        </div>
      ) : null}
      {children}
    </AppShell>
  );
}
