import Link from "next/link";
import {
  BadgeCheck,
  Banknote,
  ChevronRight,
  Clock,
  Hourglass,
  Lock,
  ShieldCheck,
  Store,
  TriangleAlert,
  Users,
  Zap,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { formatBDT } from "@/lib/money";
import { formatDateBD } from "@/lib/dates";
import { ageLabel } from "@/lib/admin/display";
import {
  AdminEmpty,
  AdminSection,
  AdminStatCard,
} from "@/components/admin/admin-ui";
import { cn } from "@/lib/utils";

/**
 * Developer Panel overview (professional + improve-more + home
 * heading polish, owner 2026-12-19). Presentational: the page computes every number from
 * the real RPCs and passes them in — hero key numbers, plan
 * distribution bars, 6-month signup/revenue bars, quick actions and
 * recent pharmacies all come from rows already fetched. Nothing
 * invented here.
 */
export type AdminOverviewProps = {
  email: string | null;
  totalPharmacies: number;
  totalUsers: number;
  trialCount: number;
  activeCount: number;
  graceCount: number;
  lockedCount: number;
  pendingPayments: {
    payment_id: string;
    pharmacy_name: string;
    method: string;
    trx_id: string;
    amount: number;
    ageDays: number;
  }[];
  verifiedRevenue: number;
  trialsEndingSoon: {
    organization_id: string;
    pharmacy_name: string;
    trial_ends_at: string | null;
  }[];
  planDistribution: { plan: string; label: string; count: number }[];
  signupsByMonth: { key: string; label: string; total: number }[];
  revenueByMonth: { key: string; label: string; total: number }[];
  recentPharmacies: {
    organization_id: string;
    pharmacy_name: string;
    owner_name: string | null;
    created_at: string;
  }[];
};

function MonthBars({
  title,
  buckets,
  format,
}: {
  title: string;
  buckets: { key: string; label: string; total: number }[];
  format: (value: number) => string;
}) {
  const max = Math.max(1, ...buckets.map((b) => b.total));
  return (
    <Card>
      <CardContent className="p-4">
        <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
          {title}
        </p>
        <div className="mt-3 flex h-24 items-end gap-2">
          {buckets.map((bucket) => (
            <div
              key={bucket.key}
              className="flex min-w-0 flex-1 flex-col items-center gap-1.5"
            >
              <span className="max-w-full truncate text-[11px] font-semibold tabular-nums">
                {bucket.total > 0 ? format(bucket.total) : ""}
              </span>
              <div
                className={cn(
                  "w-full max-w-9 rounded-t-md",
                  bucket.total > 0
                    ? "bg-gradient-to-t from-brand-700 to-brand-500"
                    : "bg-muted",
                )}
                style={{
                  height: `${Math.max(4, Math.round((bucket.total / max) * 56))}px`,
                }}
              />
              <span className="text-[11px] font-medium text-muted-foreground">
                {bucket.label}
              </span>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

export function AdminOverview(props: AdminOverviewProps) {
  const stats = [
    {
      label: "Pharmacies",
      value: String(props.totalPharmacies),
      icon: Store,
      href: "/admin/pharmacies",
    },
    {
      label: "Users",
      value: String(props.totalUsers),
      icon: Users,
      href: "/admin/pharmacies",
    },
    {
      label: "On trial",
      value: String(props.trialCount),
      icon: Hourglass,
      href: "/admin/subscriptions",
    },
    {
      label: "Paid & active",
      value: String(props.activeCount),
      icon: BadgeCheck,
      href: "/admin/subscriptions",
    },
    {
      label: "In grace",
      value: String(props.graceCount),
      icon: TriangleAlert,
      href: "/admin/subscriptions",
      alert: props.graceCount > 0,
    },
    {
      label: "Locked",
      value: String(props.lockedCount),
      icon: Lock,
      href: "/admin/subscriptions",
      alert: props.lockedCount > 0,
    },
    {
      label: "Payments waiting",
      value: String(props.pendingPayments.length),
      icon: Clock,
      href: "/admin/subscriptions",
      alert: props.pendingPayments.length > 0,
    },
    {
      label: "Verified revenue",
      value: formatBDT(props.verifiedRevenue),
      icon: Banknote,
      href: "/admin/subscriptions",
    },
  ];

  const heroNumbers = [
    { label: "Pharmacies", value: String(props.totalPharmacies) },
    { label: "Paid & active", value: String(props.activeCount) },
    { label: "Revenue", value: formatBDT(props.verifiedRevenue) },
    { label: "Waiting", value: String(props.pendingPayments.length) },
  ];

  const quickActions = [
    {
      label: "Verify pending payments",
      count: props.pendingPayments.length,
      icon: Clock,
      href: "/admin/subscriptions",
      alert: props.pendingPayments.length > 0,
    },
    {
      label: "Trials ending in 7 days",
      count: props.trialsEndingSoon.length,
      icon: Hourglass,
      href: "/admin/subscriptions",
      alert: props.trialsEndingSoon.length > 0,
    },
    {
      label: "Grace / locked pharmacies",
      count: props.graceCount + props.lockedCount,
      icon: Lock,
      href: "/admin/subscriptions",
      alert: props.graceCount + props.lockedCount > 0,
    },
  ];

  const planMax = Math.max(1, ...props.planDistribution.map((p) => p.count));

  return (
    <div>
      <div className="relative mb-4 overflow-hidden rounded-3xl bg-gradient-to-br from-brand-700 via-brand-900 to-brand-950 px-5 py-6 text-white shadow-md">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-20 size-56 rounded-full bg-brand-400/25 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -left-10 size-48 rounded-full bg-emerald-400/15 blur-3xl"
        />
        <div className="relative">
          <div className="flex items-center gap-3.5">
            <span className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-white/10 shadow-inner ring-1 ring-inset ring-white/25">
              <ShieldCheck className="size-7" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-brand-200">
                Flexpharma · Platform
              </p>
              <h1 className="truncate text-[26px] font-extrabold leading-tight tracking-tight">
                Developer Panel
              </h1>
              <p className="truncate text-xs text-white/75">
                {props.email ?? "Platform administration"}
              </p>
            </div>
          </div>
          <p className="mt-4 text-sm text-white/85">
            {props.pendingPayments.length > 0
              ? `${props.pendingPayments.length} payment${props.pendingPayments.length === 1 ? "" : "s"} waiting · ${props.trialsEndingSoon.length} trial${props.trialsEndingSoon.length === 1 ? "" : "s"} ending soon`
              : props.trialsEndingSoon.length > 0
                ? `No payments waiting · ${props.trialsEndingSoon.length} trial${props.trialsEndingSoon.length === 1 ? "" : "s"} ending soon`
                : "All clear — no payments waiting."}
          </p>
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {heroNumbers.map((item) => (
              <div
                key={item.label}
                className="min-w-0 rounded-2xl bg-white/10 px-3 py-2.5 ring-1 ring-inset ring-white/15 backdrop-blur"
              >
                <p className="truncate text-lg font-extrabold leading-tight tabular-nums">
                  {item.value}
                </p>
                <p className="truncate text-[11px] font-medium text-white/75">
                  {item.label}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {props.pendingPayments.length > 0 ? (
        <Link
          href="/admin/subscriptions"
          className="mb-4 flex items-center gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900 transition hover:bg-amber-100 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200"
        >
          <Clock className="size-5 shrink-0" aria-hidden="true" />
          <span className="min-w-0 flex-1">
            {props.pendingPayments.length}{" "}
            {props.pendingPayments.length === 1 ? "payment" : "payments"}{" "}
            waiting for verification
          </span>
          <ChevronRight className="size-4 shrink-0" aria-hidden="true" />
        </Link>
      ) : null}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((stat) => (
          <AdminStatCard key={stat.label} {...stat} />
        ))}
      </div>

      <AdminSection title="Quick actions">
        <Card>
          <CardContent className="p-2">
            <ul>
              {quickActions.map((action) => (
                <li key={action.label}>
                  <Link
                    href={action.href}
                    className="flex items-center gap-3 rounded-xl px-2.5 py-2.5 text-sm transition hover:bg-brand-50 dark:hover:bg-brand-950/50"
                  >
                    <span
                      className={cn(
                        "flex size-9 shrink-0 items-center justify-center rounded-lg ring-1 ring-inset",
                        action.alert
                          ? "bg-amber-100 text-amber-700 ring-amber-200 dark:bg-amber-900/60 dark:text-amber-300 dark:ring-amber-800"
                          : "bg-brand-50 text-brand-700 ring-brand-100 dark:bg-brand-950/60 dark:text-brand-300 dark:ring-brand-900",
                      )}
                    >
                      <action.icon className="size-4" aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1 truncate font-semibold">
                      {action.label}
                    </span>
                    <span
                      className={cn(
                        "shrink-0 rounded-full px-2 py-0.5 text-xs font-bold tabular-nums ring-1 ring-inset",
                        action.alert
                          ? "bg-amber-100 text-amber-800 ring-amber-200 dark:bg-amber-900/60 dark:text-amber-200 dark:ring-amber-800"
                          : "bg-muted text-muted-foreground ring-border",
                      )}
                    >
                      {action.count}
                    </span>
                    <ChevronRight
                      className="size-4 shrink-0 text-muted-foreground"
                      aria-hidden="true"
                    />
                  </Link>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </AdminSection>

      <div className="grid gap-4 lg:grid-cols-2">
        <AdminSection title="Plans">
          <Card>
            <CardContent className="space-y-3 p-4">
              {props.planDistribution.map((plan) => (
                <div key={plan.plan}>
                  <div className="mb-1 flex items-center justify-between text-sm">
                    <span className="font-semibold">{plan.label}</span>
                    <span className="tabular-nums text-muted-foreground">
                      {plan.count}
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-brand-700 to-brand-500"
                      style={{
                        width: `${Math.round((plan.count / planMax) * 100)}%`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </AdminSection>

        <AdminSection title="Last 6 months">
          <div className="space-y-4">
            <MonthBars
              title="New pharmacies"
              buckets={props.signupsByMonth}
              format={(value) => String(value)}
            />
            <MonthBars
              title="Verified revenue"
              buckets={props.revenueByMonth}
              format={(value) => formatBDT(value)}
            />
          </div>
        </AdminSection>
      </div>

      <div className="grid gap-6 lg:grid-cols-2 lg:gap-4">
        <AdminSection
          title="Needs attention — payments"
          count={props.pendingPayments.length}
        >
          {props.pendingPayments.length === 0 ? (
            <AdminEmpty>No payments waiting for verification.</AdminEmpty>
          ) : (
            <Card>
              <CardContent className="p-2">
                <ul>
                  {props.pendingPayments.slice(0, 5).map((payment) => (
                    <li key={payment.payment_id}>
                      <Link
                        href="/admin/subscriptions"
                        className="flex items-center justify-between gap-3 rounded-xl px-2.5 py-2.5 text-sm transition hover:bg-brand-50 dark:hover:bg-brand-950/50"
                      >
                        <span className="min-w-0">
                          <span className="block truncate font-semibold">
                            {payment.pharmacy_name}
                          </span>
                          <span className="block truncate text-xs capitalize text-muted-foreground">
                            {payment.method} · {payment.trx_id} ·{" "}
                            {ageLabel(payment.ageDays)}
                          </span>
                        </span>
                        <span className="flex shrink-0 items-center gap-1 font-semibold tabular-nums">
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
              </CardContent>
            </Card>
          )}
        </AdminSection>

        <AdminSection
          title="Trials ending in 7 days"
          count={props.trialsEndingSoon.length}
        >
          {props.trialsEndingSoon.length === 0 ? (
            <AdminEmpty>No trials ending soon.</AdminEmpty>
          ) : (
            <Card>
              <CardContent className="p-2">
                <ul>
                  {props.trialsEndingSoon.map((row) => (
                    <li key={row.organization_id}>
                      <Link
                        href="/admin/subscriptions"
                        className="flex items-center justify-between gap-3 rounded-xl px-2.5 py-2.5 text-sm transition hover:bg-brand-50 dark:hover:bg-brand-950/50"
                      >
                        <span className="min-w-0 truncate font-semibold">
                          {row.pharmacy_name}
                        </span>
                        <span className="flex shrink-0 items-center gap-1 text-muted-foreground">
                          {row.trial_ends_at
                            ? `Ends ${formatDateBD(row.trial_ends_at)}`
                            : "—"}
                          <ChevronRight className="size-4" aria-hidden="true" />
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}
        </AdminSection>
      </div>

      <AdminSection title="Recent pharmacies" count={props.recentPharmacies.length}>
        {props.recentPharmacies.length === 0 ? (
          <AdminEmpty>No pharmacies yet.</AdminEmpty>
        ) : (
          <Card>
            <CardContent className="p-2">
              <ul>
                {props.recentPharmacies.map((pharmacy) => (
                  <li key={pharmacy.organization_id}>
                    <Link
                      href="/admin/pharmacies"
                      className="flex items-center gap-3 rounded-xl px-2.5 py-2.5 text-sm transition hover:bg-brand-50 dark:hover:bg-brand-950/50"
                    >
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700 ring-1 ring-inset ring-brand-100 dark:bg-brand-950/60 dark:text-brand-300 dark:ring-brand-900">
                        <Zap className="size-4" aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold">
                          {pharmacy.pharmacy_name}
                        </span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {pharmacy.owner_name ?? "—"}
                        </span>
                      </span>
                      <span className="shrink-0 text-xs text-muted-foreground">
                        {formatDateBD(pharmacy.created_at)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        )}
      </AdminSection>
    </div>
  );
}
