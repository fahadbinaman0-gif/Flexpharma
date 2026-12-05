import Link from "next/link";
import {
  BadgeCheck,
  Banknote,
  ChevronRight,
  Clock,
  Hourglass,
  Store,
  Users,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatBDT } from "@/lib/money";
import { formatDateBD } from "@/lib/dates";
import { getCurrentUser } from "@/lib/server/membership";
import {
  getPlatformOverview,
  listSubscriptionPayments,
  listSubscriptions,
  listTrialsEndingSoon,
} from "@/lib/server/platform-admin";

/**
 * Developer Panel home — digital overview (refreshed 2026-12-02).
 *
 * Real platform-wide numbers only: totals from platform_overview()
 * (migration 0003), subscription counts from list_subscriptions(),
 * pending payments and verified revenue from
 * list_subscription_payments(), trials ending soon from
 * listTrialsEndingSoon(). Nothing here is invented — a zero stays a
 * zero until a real pharmacy, trial or payment exists.
 *
 * "Needs attention" lists the two things an admin must act on:
 * payments waiting for verification, and trials ending within 7 days.
 *
 * Every card and every attention row is a real link (2026-12-02 fix):
 * the first version showed stat cards that looked clickable but went
 * nowhere when tapped. A stat card now opens the page it describes —
 * Pharmacies/Users open the pharmacy list, the money and trial cards
 * open Subscriptions.
 */
export default async function AdminHomePage() {
  // Three round trips only: overview, subscriptions, ALL payments
  // (one call, split by status below — pending and verified used to
  // be two separate calls). The trials list reuses the subscription
  // rows already fetched here instead of calling list_subscriptions()
  // a second time.
  const [user, overview, subscriptions, allPayments] = await Promise.all([
    getCurrentUser(),
    getPlatformOverview(),
    listSubscriptions(),
    listSubscriptionPayments(),
  ]);
  const pendingPayments = allPayments.filter(
    (p) => p.status === "pending",
  );
  const verifiedPayments = allPayments.filter(
    (p) => p.status === "verified",
  );
  const trialsEndingSoon = await listTrialsEndingSoon(subscriptions);

  const trialCount = subscriptions.filter((s) => s.status === "trial").length;
  const activeCount = subscriptions.filter(
    (s) => s.status === "active",
  ).length;
  const verifiedRevenue = verifiedPayments.reduce(
    (sum, payment) => sum + Number(payment.amount),
    0,
  );

  const stats = [
    {
      label: "Pharmacies",
      value: String(overview.total_pharmacies),
      note: "Pharmacy organisations on the platform",
      icon: Store,
      href: "/admin/pharmacies",
    },
    {
      label: "On trial",
      value: String(trialCount),
      note: "Pharmacies in their free trial",
      icon: Hourglass,
      href: "/admin/subscriptions",
    },
    {
      label: "Paid & active",
      value: String(activeCount),
      note: "Pharmacies with an active paid plan",
      icon: BadgeCheck,
      href: "/admin/subscriptions",
    },
    {
      label: "Payments waiting",
      value: String(pendingPayments.length),
      note: "Manual payments to verify or reject",
      icon: Clock,
      href: "/admin/subscriptions",
    },
    {
      label: "Verified revenue",
      value: formatBDT(verifiedRevenue),
      note: "Total of verified manual payments",
      icon: Banknote,
      href: "/admin/subscriptions",
    },
    {
      label: "Users",
      value: String(overview.total_users),
      note: "Signed-up accounts (includes test accounts)",
      icon: Users,
      href: "/admin/pharmacies",
    },
  ];

  return (
    <div>
      <div className="mb-6 rounded-2xl bg-brand-950 px-6 py-6 text-white">
        <h1 className="text-2xl font-bold tracking-tight">
          Developer Panel
        </h1>
        <p className="mt-1 text-sm leading-relaxed text-brand-100/80">
          Platform administration for Flexpharma — your SaaS at a
          glance. Tap any card to open what it describes.
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {stats.map((stat) => (
          <Link
            key={stat.label}
            href={stat.href}
            className="group block h-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
          >
            <Card className="h-full transition group-hover:-translate-y-0.5 group-hover:border-brand-300 group-hover:shadow-md">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">
                  {stat.label}
                </CardTitle>
                <span className="flex size-8 items-center justify-center rounded-md bg-brand-50 text-brand-700 transition group-hover:bg-brand-600 group-hover:text-white">
                  <stat.icon className="size-4" aria-hidden="true" />
                </span>
              </CardHeader>
              <CardContent>
                <p className="flex items-center gap-1 text-3xl font-bold tracking-tight">
                  {stat.value}
                  <ChevronRight
                    className="size-5 text-brand-700 opacity-0 transition group-hover:translate-x-0.5 group-hover:opacity-100"
                    aria-hidden="true"
                  />
                </p>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                  {stat.note}
                </p>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Needs attention — payments</CardTitle>
          </CardHeader>
          <CardContent>
            {pendingPayments.length === 0 ? (
              <p className="text-sm leading-relaxed text-muted-foreground">
                No payments waiting for verification.
              </p>
            ) : (
              <ul className="space-y-1">
                {pendingPayments.slice(0, 5).map((payment) => (
                  <li key={payment.payment_id}>
                    <Link
                      href="/admin/subscriptions"
                      className="flex items-center justify-between gap-3 rounded-xl px-2 py-2 text-sm transition hover:bg-brand-50"
                    >
                      <span className="min-w-0">
                        <span className="block truncate font-medium">
                          {payment.pharmacy_name}
                        </span>
                        <span className="block text-xs text-muted-foreground">
                          {payment.method} · {payment.trx_id}
                        </span>
                      </span>
                      <span className="flex shrink-0 items-center gap-1 font-medium">
                        {formatBDT(payment.amount)}
                        <ChevronRight
                          className="size-4 text-muted-foreground"
                          aria-hidden="true"
                        />
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-4 text-sm">
              <Link
                href="/admin/subscriptions"
                className="font-medium text-brand-700 hover:underline"
              >
                Open Subscriptions →
              </Link>
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Trials ending in 7 days</CardTitle>
          </CardHeader>
          <CardContent>
            {trialsEndingSoon.length === 0 ? (
              <p className="text-sm leading-relaxed text-muted-foreground">
                No trials ending soon.
              </p>
            ) : (
              <ul className="space-y-1">
                {trialsEndingSoon.map((row) => (
                  <li key={row.organization_id}>
                    <Link
                      href="/admin/subscriptions"
                      className="flex items-center justify-between gap-3 rounded-xl px-2 py-2 text-sm transition hover:bg-brand-50"
                    >
                      <span className="min-w-0 truncate font-medium">
                        {row.pharmacy_name}
                      </span>
                      <span className="flex shrink-0 items-center gap-1 text-muted-foreground">
                        {row.trial_ends_at
                          ? `Ends ${formatDateBD(row.trial_ends_at)}`
                          : "—"}
                        <ChevronRight
                          className="size-4"
                          aria-hidden="true"
                        />
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
              Signed in as{" "}
              <span className="font-medium text-foreground">
                {user?.email ?? "unknown"}
              </span>
              .
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
