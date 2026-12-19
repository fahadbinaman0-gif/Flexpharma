import type { ReactNode } from "react";
import { CalendarClock, Crown } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import {
  PLANS,
  subscriptionEnforcement,
  subscriptionState,
} from "@/lib/subscriptions/plans";
import { formatBDT } from "@/lib/money";
import { formatDateBD } from "@/lib/dates";
import { cn } from "@/lib/utils";
import type { Dictionary } from "@/lib/i18n/dictionary";
import type {
  SubscriptionPaymentRow,
  SubscriptionRow,
} from "@/lib/supabase/database.types";
import type { PlanUsage } from "@/lib/server/plan-limits";

/**
 * Presentational Subscription page (owner, 2026-12-18: professional
 * section, short wording): current-plan hero card with status badge,
 * expiry + days left and usage-vs-limit progress rows, then the
 * plans/payment block (client, passed as children), then payment
 * history as tidy rows. Data fetching stays in SubscriptionSection.
 */
export function SubscriptionView({
  t,
  subscription,
  usage,
  payments,
  now,
  children,
}: {
  t: Dictionary;
  subscription: SubscriptionRow | null;
  usage: PlanUsage;
  payments: SubscriptionPaymentRow[];
  now: Date;
  children: ReactNode;
}) {
  const plan = subscription ? PLANS[subscription.plan] : null;
  const enforcement = subscriptionEnforcement(subscription, now);
  const state = subscriptionState(subscription, now);
  const endDate =
    subscription?.status === "trial"
      ? subscription.trial_ends_at
      : subscription?.current_period_end;
  const statusLabel = !subscription
    ? "—"
    : enforcement.state === "grace"
      ? t.subscription.grace
      : enforcement.state === "locked"
        ? t.subscription.locked
        : t.subscription.statuses[subscription.status];
  const daysLeft =
    enforcement.state === "grace"
      ? enforcement.graceDaysLeft
      : state.daysLeft;

  const usageRows = plan
    ? [
        {
          label: t.subscription.usersLabel,
          used: usage.users,
          limit: plan.maxUsers,
        },
        {
          label: t.subscription.medicinesLabel,
          used: usage.medicines,
          limit: plan.maxMedicines,
        },
        {
          label: t.subscription.branchesLabel,
          used: usage.branches,
          limit: plan.maxBranches,
        },
      ]
    : [];

  return (
    <div className="mb-6 flex flex-col gap-5">
      <h2 className="text-lg font-semibold">{t.subscription.title}</h2>

      {/* Current plan */}
      <Card className="overflow-hidden border-brand-200 dark:border-brand-900">
        <CardContent className="p-0">
          <div className="flex items-center gap-3.5 bg-gradient-to-r from-brand-700 to-brand-600 p-4 text-white">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-white/15">
              <Crown className="size-6" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-xs uppercase tracking-wide text-white/75">
                {t.subscription.currentPlan}
              </p>
              <p className="truncate text-xl font-bold leading-tight">
                {plan?.name ?? "—"}
              </p>
            </div>
            <span
              className={cn(
                "shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold",
                enforcement.state === "ok" && "bg-emerald-400/90 text-emerald-950",
                enforcement.state === "grace" && "bg-amber-300 text-amber-950",
                enforcement.state === "locked" && "bg-red-400 text-red-950",
              )}
            >
              {statusLabel}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 pt-3.5 text-sm">
            <span className="flex items-center gap-1.5 text-muted-foreground">
              <CalendarClock className="size-4" aria-hidden="true" />
              {subscription?.status === "trial"
                ? t.subscription.trialEnds
                : t.subscription.paidUntil}
            </span>
            <span className="font-semibold tabular-nums">
              {endDate ? formatDateBD(endDate) : "—"}
            </span>
            {daysLeft !== null && daysLeft > 0 ? (
              <span className="rounded-full bg-brand-50 px-2 py-0.5 text-xs font-medium text-brand-700 dark:bg-brand-950/60 dark:text-brand-300">
                {daysLeft === 1
                  ? t.subscription.dayLeftShort
                  : t.subscription.daysLeftShort.replace(
                      "{n}",
                      String(daysLeft),
                    )}
              </span>
            ) : null}
          </div>

          {usageRows.length > 0 ? (
            <div className="flex flex-col gap-3 px-4 pb-4 pt-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {t.subscription.usage}
              </p>
              {usageRows.map((row) => {
                const pct =
                  row.limit !== null && row.used !== null && row.limit > 0
                    ? Math.min(100, Math.round((row.used / row.limit) * 100))
                    : null;
                return (
                  <div key={row.label}>
                    <div className="mb-1 flex items-baseline justify-between text-sm">
                      <span>{row.label}</span>
                      <span className="tabular-nums text-muted-foreground">
                        {row.used !== null
                          ? `${row.used.toLocaleString("en-BD")} / `
                          : ""}
                        {row.limit === null
                          ? t.subscription.unlimited
                          : row.limit.toLocaleString("en-BD")}
                      </span>
                    </div>
                    <div
                      className="h-1.5 overflow-hidden rounded-full bg-muted"
                      role="progressbar"
                      aria-label={row.label}
                      aria-valuenow={pct ?? undefined}
                      aria-valuemin={0}
                      aria-valuemax={100}
                    >
                      {pct !== null ? (
                        <div
                          className={cn(
                            "h-full rounded-full",
                            pct >= 100
                              ? "bg-red-500"
                              : pct >= 80
                                ? "bg-amber-500"
                                : "bg-brand-600",
                          )}
                          style={{ width: `${Math.max(pct, 2)}%` }}
                        />
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : null}
        </CardContent>
      </Card>

      {children}

      {/* Payment history */}
      <div>
        <h3 className="mb-2.5 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          {t.subscription.paymentHistory}
        </h3>
        {payments.length === 0 ? (
          <Card>
            <CardContent className="p-4 text-sm text-muted-foreground">
              {t.subscription.noPayments}
            </CardContent>
          </Card>
        ) : (
          <Card>
            <ul className="divide-y">
              {payments.map((payment) => (
                <li
                  key={payment.id}
                  className="flex items-center gap-3 px-4 py-3 text-sm"
                >
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">
                      {PLANS[payment.plan].name}
                      <span className="ml-2 font-normal capitalize text-muted-foreground">
                        {payment.method}
                      </span>
                    </p>
                    <p className="truncate text-xs tabular-nums text-muted-foreground">
                      {formatDateBD(payment.created_at)} · {payment.trx_id}
                    </p>
                  </div>
                  <span className="shrink-0 font-semibold tabular-nums">
                    {formatBDT(payment.amount)}
                  </span>
                  <span
                    className={cn(
                      "shrink-0 rounded-full px-2 py-0.5 text-xs font-medium",
                      payment.status === "verified" &&
                        "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300",
                      payment.status === "pending" &&
                        "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300",
                      payment.status === "rejected" &&
                        "bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300",
                    )}
                  >
                    {t.subscription.paymentStatuses[payment.status]}
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>
    </div>
  );
}
