import {
  PLANS,
  subscriptionEnforcement,
  subscriptionState,
} from "@/lib/subscriptions/plans";
import type { SubscriptionPlan } from "@/lib/supabase/database.types";

/**
 * Developer Panel display state (owner, 2026-12-19: professional +
 * improve). The database status alone (trial/active) hides the two
 * states the admin actually acts on — grace (past end date, 7-day
 * warning) and locked — so every admin list derives one display
 * state from the same enforcement rule the app itself uses. Pure:
 * `now` is passed in, never read here.
 */
export type AdminDisplayState =
  | "trial"
  | "active"
  | "grace"
  | "locked"
  | "none";

export type AdminSubscriptionLike = {
  status: string | null;
  trial_ends_at: string | null;
  current_period_end: string | null;
};

export function adminDisplayState(
  subscription: AdminSubscriptionLike | null,
  now: Date,
): { state: AdminDisplayState; daysLeft: number | null } {
  if (!subscription || !subscription.status) {
    return { state: "none", daysLeft: null };
  }
  const row = {
    status: subscription.status,
    trial_ends_at: subscription.trial_ends_at,
    current_period_end: subscription.current_period_end,
  };
  const enforcement = subscriptionEnforcement(row, now);
  if (enforcement.state === "grace") {
    return { state: "grace", daysLeft: enforcement.graceDaysLeft };
  }
  if (enforcement.state === "locked") {
    return { state: "locked", daysLeft: 0 };
  }
  const { state, daysLeft } = subscriptionState(row, now);
  if (state === "trial" || state === "active") return { state, daysLeft };
  return { state: "locked", daysLeft: 0 };
}

export const ADMIN_STATE_LABEL: Record<AdminDisplayState, string> = {
  trial: "Trial",
  active: "Active",
  grace: "Grace",
  locked: "Locked",
  none: "No plan",
};

/** Plan key → display name ("professional" → "Professional"). */
export function planLabel(plan: string | null): string {
  if (!plan) return "—";
  return PLANS[plan as SubscriptionPlan]?.name ?? plan;
}

export type AdminFilter = "all" | AdminDisplayState;

/** Search + state filter for the admin pharmacy/subscription lists. */
export function filterAdminRows<
  T extends { searchText: string; displayState: AdminDisplayState },
>(rows: T[], query: string, filter: AdminFilter): T[] {
  const needle = query.trim().toLowerCase();
  return rows.filter((row) => {
    if (filter !== "all" && row.displayState !== filter) return false;
    if (!needle) return true;
    return row.searchText.toLowerCase().includes(needle);
  });
}

/** Plan distribution for the overview bars — every plan, even at 0. */
export function planDistribution(
  plans: (string | null)[],
): { plan: string; label: string; count: number }[] {
  const order = ["starter", "standard", "professional", "business"];
  return order.map((plan) => ({
    plan,
    label: planLabel(plan),
    count: plans.filter((p) => p === plan).length,
  }));
}

const dhakaMonth = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Dhaka",
  year: "numeric",
  month: "2-digit",
});
const monthShort = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Dhaka",
  month: "short",
});

/** "2026-12" bucket key in Dhaka time, or null for a bad date. */
function monthKey(value: string): string | null {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  const parts = dhakaMonth.formatToParts(date);
  const year = parts.find((p) => p.type === "year")?.value;
  const month = parts.find((p) => p.type === "month")?.value;
  return year && month ? `${year}-${month}` : null;
}

/**
 * Last `months` calendar months (Dhaka) ending with now's month,
 * oldest first, with a value summed per month. Pure: now passed in.
 */
export function monthlyBuckets(
  entries: { date: string; value: number }[],
  now: Date,
  months = 6,
): { key: string; label: string; total: number }[] {
  const buckets: { key: string; label: string; total: number }[] = [];
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 15));
    const key = monthKey(d.toISOString());
    if (!key) continue;
    buckets.push({ key, label: monthShort.format(d), total: 0 });
  }
  const byKey = new Map(buckets.map((b) => [b.key, b]));
  for (const entry of entries) {
    const key = monthKey(entry.date);
    const bucket = key ? byKey.get(key) : undefined;
    if (bucket) bucket.total += entry.value;
  }
  return buckets;
}

/** Whole days since a timestamp (floor, never negative). */
export function ageDays(createdAt: string, now: Date): number {
  const then = new Date(createdAt).getTime();
  if (Number.isNaN(then)) return 0;
  return Math.max(0, Math.floor((now.getTime() - then) / 86_400_000));
}

export function ageLabel(days: number): string {
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  return `${days} days ago`;
}

/**
 * Expiry bar fill 0–1: locked empty, grace drains over its 7 days,
 * trial/active fill up to a 30-day horizon (more = full bar).
 */
export function expiryFraction(
  state: AdminDisplayState,
  daysLeft: number | null,
): number {
  if (state === "locked" || state === "none" || daysLeft == null) return 0;
  const horizon = state === "grace" ? 7 : 30;
  return Math.min(1, Math.max(0, daysLeft / horizon));
}
