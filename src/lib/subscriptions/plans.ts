import type { SubscriptionPlan } from "@/lib/supabase/database.types";

/**
 * Plan definitions — the single source of truth for pricing and limits.
 *
 * Prices approved by owner 2026-12-23 after market check
 * (499/999/1,999/3,499+); editable in Developer Panel, these are
 * the fallbacks. Limits are per pharmacy:
 * - maxUsers: members of the pharmacy (Owner + Manager + Staff).
 * - maxMedicines: active medicines in the catalogue.
 * - maxBranches: branches of the pharmacy. Note: the app creates one
 *   default branch per pharmacy today and has no branch-creation UI yet,
 *   so every pharmacy currently has exactly 1 branch whatever its plan —
 *   the higher branch limits take effect when branch management lands.
 * - null means unlimited.
 *
 * The trial is the Starter plan (the database trigger creates a Starter
 * trial when a pharmacy is created), so trial limits are Starter limits.
 */
export type PlanLimits = {
  name: string;
  priceMonthly: number;
  /** "from" for Business — the price is a starting price, agreed per pharmacy. */
  priceNote?: string;
  maxUsers: number | null;
  maxMedicines: number | null;
  maxBranches: number | null;
  tagline: string;
};

export const PLANS: Record<SubscriptionPlan, PlanLimits> = {
  starter: {
    name: "Starter",
    priceMonthly: 499,
    maxUsers: 2,
    maxMedicines: 1000,
    maxBranches: 1,
    tagline: "For a small shop getting started.",
  },
  standard: {
    name: "Standard",
    priceMonthly: 999,
    maxUsers: 5,
    maxMedicines: 5000,
    maxBranches: 1,
    tagline: "For a busy shop with a small team.",
  },
  professional: {
    name: "Professional",
    priceMonthly: 1999,
    maxUsers: 10,
    maxMedicines: null,
    maxBranches: 3,
    tagline: "For a large pharmacy with several counters.",
  },
  business: {
    name: "Business",
    priceMonthly: 3499,
    priceNote: "from",
    maxUsers: null,
    maxMedicines: null,
    maxBranches: null,
    tagline: "For chains and large businesses — price agreed per pharmacy.",
  },
};

export const PLAN_ORDER: SubscriptionPlan[] = [
  "starter",
  "standard",
  "professional",
  "business",
];

/**
 * Editable plan prices (owner, 2026-12-19): the Developer Panel
 * stores one platform_settings row per plan
 * (plan_price_starter, …). Every price surface reads the merged
 * result; PLANS above stays the fallback when a row is missing or
 * invalid, so the app is safe before migration 0049 is applied.
 * A price change applies to new payments only — paid subscriptions
 * and past payments never change.
 */
export type PlanPrices = Record<SubscriptionPlan, number>;

export function defaultPlanPrices(): PlanPrices {
  return {
    starter: PLANS.starter.priceMonthly,
    standard: PLANS.standard.priceMonthly,
    professional: PLANS.professional.priceMonthly,
    business: PLANS.business.priceMonthly,
  };
}

export function planPriceKey(plan: SubscriptionPlan): string {
  return `plan_price_${plan}`;
}

export function mergePlanPrices(
  rows: { key: string; value: unknown }[],
): PlanPrices {
  const prices = defaultPlanPrices();
  for (const plan of PLAN_ORDER) {
    const row = rows.find((item) => item.key === planPriceKey(plan));
    const value =
      typeof row?.value === "number" ? row.value : Number(row?.value);
    if (Number.isInteger(value) && value >= 1 && value <= 100000) {
      prices[plan] = value;
    }
  }
  return prices;
}

/** A limit of null means unlimited; otherwise the number itself, grouped like prices (5,000). */
export function formatLimit(limit: number | null): string {
  return limit === null ? "Unlimited" : limit.toLocaleString("en-BD");
}

/** True when adding one more item would exceed the plan's limit. */
export function limitReached(count: number, limit: number | null): boolean {
  return limit !== null && count >= limit;
}

/** Grace after a trial / paid period ends: the app keeps working and
 * shows a warning for this many days, then locks until renewed. */
export const GRACE_DAYS = 7;

export type EnforcementState = "ok" | "grace" | "locked";

/**
 * Enforcement decision for a subscription row (or null when the
 * pharmacy has no subscription row at all). Trial/active within their
 * dates → "ok". Past the end date → "grace" for GRACE_DAYS, then
 * "locked". No row, cancelled/expired status, or a missing end date
 * → "locked" (fail-closed; the trial trigger creates a row for every
 * real pharmacy, so "none" should not happen in practice).
 * graceDaysLeft is the whole days of grace remaining, or null when
 * the state is "ok".
 */
export function subscriptionEnforcement(
  subscription: {
    status: string;
    trial_ends_at: string | null;
    current_period_end: string | null;
  } | null,
  now: Date,
): { state: EnforcementState; graceDaysLeft: number | null } {
  const { state } = subscriptionState(subscription, now);
  if (state === "trial" || state === "active") {
    return { state: "ok", graceDaysLeft: null };
  }
  if (!subscription) return { state: "locked", graceDaysLeft: 0 };
  // Only a trial / active plan that ran past its end date gets grace.
  // A cancelled or already-expired plan locks at once, not 7 days later.
  if (subscription.status !== "trial" && subscription.status !== "active") {
    return { state: "locked", graceDaysLeft: 0 };
  }
  const end =
    subscription.status === "trial"
      ? subscription.trial_ends_at
      : subscription.current_period_end;
  if (!end) return { state: "locked", graceDaysLeft: 0 };
  const graceUntil =
    new Date(end).getTime() + GRACE_DAYS * 24 * 60 * 60 * 1000;
  const msLeft = graceUntil - now.getTime();
  if (msLeft <= 0) return { state: "locked", graceDaysLeft: 0 };
  return {
    state: "grace",
    graceDaysLeft: Math.ceil(msLeft / (1000 * 60 * 60 * 24)),
  };
}

export type SubscriptionState = "trial" | "active" | "expired" | "none";

/**
 * Pure subscription-state check, shared by both enforcement designs
 * (block at once / warn first). Given a subscription row (or null when
 * the pharmacy has no subscription row at all) and "now", it reports
 * whether the pharmacy may use the app and how many whole days remain.
 * - trial: valid until trial_ends_at.
 * - active: valid until current_period_end.
 * - expired / cancelled / past the end date: expired.
 * - no row: "none" — treated as expired by callers (fail-closed; the
 *   trial trigger creates a row for every real pharmacy).
 */
export function subscriptionState(
  subscription: {
    status: string;
    trial_ends_at: string | null;
    current_period_end: string | null;
  } | null,
  now: Date,
): { state: SubscriptionState; daysLeft: number | null } {
  if (!subscription) return { state: "none", daysLeft: null };
  const end =
    subscription.status === "trial"
      ? subscription.trial_ends_at
      : subscription.current_period_end;
  if (subscription.status !== "trial" && subscription.status !== "active") {
    return { state: "expired", daysLeft: 0 };
  }
  if (!end) return { state: "expired", daysLeft: 0 };
  const msLeft = new Date(end).getTime() - now.getTime();
  if (msLeft <= 0) return { state: "expired", daysLeft: 0 };
  const daysLeft = Math.ceil(msLeft / (1000 * 60 * 60 * 24));
  return {
    state: subscription.status === "trial" ? "trial" : "active",
    daysLeft,
  };
}
