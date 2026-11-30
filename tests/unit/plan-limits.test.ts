import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  GRACE_DAYS,
  PLANS,
  PLAN_ORDER,
  formatLimit,
  limitReached,
  subscriptionEnforcement,
  subscriptionState,
} from "@/lib/subscriptions/plans";

// Phase 8 plan limits (user decision 2026-11-29 22:18): different limits
// per plan — users, medicines, branches. Prices are the Phase 8
// proposals, not market-validated.
describe("plan definitions", () => {
  it("defines all four plans in order", () => {
    expect(PLAN_ORDER).toEqual([
      "starter",
      "standard",
      "professional",
      "business",
    ]);
    for (const key of PLAN_ORDER) {
      expect(PLANS[key].name).toBeTruthy();
    }
  });

  it("uses the proposed monthly prices", () => {
    expect(PLANS.starter.priceMonthly).toBe(499);
    expect(PLANS.standard.priceMonthly).toBe(799);
    expect(PLANS.professional.priceMonthly).toBe(1499);
    expect(PLANS.business.priceMonthly).toBe(2499);
    expect(PLANS.business.priceNote).toBe("from");
  });

  it("raises limits with price, and Business is unlimited", () => {
    expect(PLANS.starter.maxUsers).toBe(2);
    expect(PLANS.standard.maxUsers).toBe(5);
    expect(PLANS.professional.maxUsers).toBe(10);
    expect(PLANS.business.maxUsers).toBeNull();
    expect(PLANS.starter.maxMedicines).toBe(500);
    expect(PLANS.standard.maxMedicines).toBe(2000);
    expect(PLANS.professional.maxMedicines).toBe(10000);
    expect(PLANS.business.maxMedicines).toBeNull();
    expect(PLANS.starter.maxBranches).toBe(1);
    expect(PLANS.professional.maxBranches).toBe(3);
    expect(PLANS.business.maxBranches).toBeNull();
  });

  it("formats limits plainly, grouped like prices", () => {
    expect(formatLimit(500)).toBe("500");
    expect(formatLimit(2000)).toBe("2,000");
    expect(formatLimit(10000)).toBe("10,000");
    expect(formatLimit(null)).toBe("Unlimited");
  });

  it("reports the limit as reached only at or above the cap", () => {
    expect(limitReached(499, 500)).toBe(false);
    expect(limitReached(500, 500)).toBe(true);
    expect(limitReached(501, 500)).toBe(true);
    expect(limitReached(999999, null)).toBe(false);
  });
});

describe("subscription state", () => {
  const now = new Date("2026-11-29T12:00:00+06:00");
  it("trial is valid until trial_ends_at, then expired", () => {
    expect(
      subscriptionState(
        { status: "trial", trial_ends_at: "2026-12-13T00:00:00+00:00", current_period_end: null },
        now,
      ),
    ).toEqual({ state: "trial", daysLeft: 14 });
    expect(
      subscriptionState(
        { status: "trial", trial_ends_at: "2026-11-29T00:00:00+00:00", current_period_end: null },
        now,
      ),
    ).toEqual({ state: "expired", daysLeft: 0 });
  });
  it("active is valid until current_period_end, then expired", () => {
    expect(
      subscriptionState(
        { status: "active", trial_ends_at: null, current_period_end: "2026-12-29T00:00:00+00:00" },
        now,
      ).state,
    ).toBe("active");
    expect(
      subscriptionState(
        { status: "active", trial_ends_at: null, current_period_end: "2026-11-01T00:00:00+00:00" },
        now,
      ),
    ).toEqual({ state: "expired", daysLeft: 0 });
  });
  it("expired, cancelled and missing rows are expired/none", () => {
    expect(
      subscriptionState(
        { status: "expired", trial_ends_at: null, current_period_end: "2026-12-29T00:00:00+00:00" },
        now,
      ).state,
    ).toBe("expired");
    expect(
      subscriptionState(
        { status: "cancelled", trial_ends_at: null, current_period_end: "2026-12-29T00:00:00+00:00" },
        now,
      ).state,
    ).toBe("expired");
    expect(subscriptionState(null, now)).toEqual({ state: "none", daysLeft: null });
  });
});

describe("subscription enforcement (7-day grace, then lock)", () => {
  const now = new Date("2026-11-29T12:00:00+06:00");
  it("trial and active within their dates are ok", () => {
    expect(
      subscriptionEnforcement(
        { status: "trial", trial_ends_at: "2026-12-13T00:00:00+00:00", current_period_end: null },
        now,
      ),
    ).toEqual({ state: "ok", graceDaysLeft: null });
    expect(
      subscriptionEnforcement(
        { status: "active", trial_ends_at: null, current_period_end: "2026-12-29T00:00:00+00:00" },
        now,
      ).state,
    ).toBe("ok");
  });
  it("gives a 7-day grace after the end date, then locks", () => {
    // Ended 2 days ago: 5 grace days left.
    expect(
      subscriptionEnforcement(
        { status: "trial", trial_ends_at: "2026-11-27T00:00:00+00:00", current_period_end: null },
        now,
      ),
    ).toEqual({ state: "grace", graceDaysLeft: 5 });
    // Ended 6 days 23 hours ago: last grace day.
    expect(
      subscriptionEnforcement(
        { status: "active", trial_ends_at: null, current_period_end: "2026-11-22T13:00:00+00:00" },
        now,
      ).state,
    ).toBe("grace");
    // Ended 7+ days ago: locked.
    expect(
      subscriptionEnforcement(
        { status: "trial", trial_ends_at: "2026-11-22T00:00:00+00:00", current_period_end: null },
        now,
      ),
    ).toEqual({ state: "locked", graceDaysLeft: 0 });
    expect(GRACE_DAYS).toBe(7);
  });
  it("locks on missing rows, cancelled status and missing end dates", () => {
    expect(subscriptionEnforcement(null, now).state).toBe("locked");
    expect(
      subscriptionEnforcement(
        { status: "cancelled", trial_ends_at: null, current_period_end: "2026-12-29T00:00:00+00:00" },
        now,
      ).state,
    ).toBe("locked");
    expect(
      subscriptionEnforcement(
        { status: "trial", trial_ends_at: null, current_period_end: null },
        now,
      ).state,
    ).toBe("locked");
  });
});

describe("medicine limit enforcement", () => {
  it("createMedicineAction checks the plan limit before inserting", () => {
    const text = readFileSync(
      join(__dirname, "../../src/lib/server/inventory-actions.ts"),
      "utf8",
    );
    expect(text).toContain("checkMedicineLimit");
    const createFn = text.slice(
      text.indexOf("export async function createMedicineAction"),
      text.indexOf("export async function updateMedicineAction"),
    );
    expect(createFn).toContain("checkMedicineLimit");
    // The limit check runs before the insert.
    expect(
      createFn.indexOf("checkMedicineLimit"),
    ).toBeLessThan(createFn.indexOf('.from("medicines").insert'));
  });
});
