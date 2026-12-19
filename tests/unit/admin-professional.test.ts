import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  adminDisplayState,
  filterAdminRows,
  planLabel,
} from "@/lib/admin/display";

/**
 * Developer Panel professional pass (owner, 2026-12-19): grace and
 * locked states visible everywhere, card lists with search/filter
 * instead of wide tables, pending payments first. Display-state
 * derivation is pure and tested directly; source guards prove the
 * pages wire it up and the money rules are untouched.
 */
const read = (relative: string) =>
  readFileSync(path.resolve(__dirname, relative), "utf8");

const overviewPage = read("../../src/app/(admin)/admin/page.tsx");
const overview = read("../../src/components/admin/admin-overview.tsx");
const pharmacyList = read("../../src/components/admin/admin-pharmacy-list.tsx");
const subscriptions = read("../../src/components/admin/admin-subscriptions.tsx");
const subscriptionsPage = read(
  "../../src/app/(admin)/admin/subscriptions/page.tsx",
);
const auditPage = read("../../src/app/(admin)/admin/audit/page.tsx");
const settingsPage = read("../../src/app/(admin)/admin/settings/page.tsx");

const NOW = new Date("2026-12-19T06:00:00Z");
const DAY = 86_400_000;
const iso = (daysFromNow: number) =>
  new Date(NOW.getTime() + daysFromNow * DAY).toISOString();

describe("admin display state", () => {
  it("derives trial/active/grace/locked from the enforcement rule", () => {
    expect(
      adminDisplayState(
        { status: "trial", trial_ends_at: iso(5), current_period_end: null },
        NOW,
      ).state,
    ).toBe("trial");
    expect(
      adminDisplayState(
        { status: "active", trial_ends_at: null, current_period_end: iso(20) },
        NOW,
      ).state,
    ).toBe("active");
    // Past the end date but inside the 7-day grace.
    const grace = adminDisplayState(
      { status: "active", trial_ends_at: null, current_period_end: iso(-2) },
      NOW,
    );
    expect(grace.state).toBe("grace");
    expect(grace.daysLeft).toBeGreaterThan(0);
    // Past grace → locked.
    expect(
      adminDisplayState(
        { status: "trial", trial_ends_at: iso(-10), current_period_end: null },
        NOW,
      ).state,
    ).toBe("locked");
    expect(adminDisplayState(null, NOW).state).toBe("none");
  });

  it("labels plans from the single source of truth", () => {
    expect(planLabel("professional")).toBe("Professional");
    expect(planLabel(null)).toBe("—");
  });

  it("search + state filter narrow the list", () => {
    const rows = [
      { searchText: "Flexpharma Medicine a@x.com", displayState: "active" as const },
      { searchText: "Walid pharmacy b@x.com", displayState: "grace" as const },
    ];
    expect(filterAdminRows(rows, "walid", "all")).toHaveLength(1);
    expect(filterAdminRows(rows, "", "grace")).toHaveLength(1);
    expect(filterAdminRows(rows, "walid", "active")).toHaveLength(0);
  });
});

describe("Developer Panel professional pass", () => {
  it("overview shows grace/locked and a pending banner", () => {
    expect(overviewPage).toContain("graceCount");
    expect(overviewPage).toContain("lockedCount");
    expect(overview).toContain("In grace");
    expect(overview).toContain("Locked");
    expect(overview).toContain("waiting for verification");
    expect(overview).toContain("Needs attention — payments");
    expect(overview).toContain("Trials ending in 7 days");
  });

  it("pharmacy list is cards with search and filter chips, no table", () => {
    expect(pharmacyList).toContain("Search name, owner, email, phone");
    expect(pharmacyList).toContain("AdminStatusPill");
    expect(pharmacyList).not.toContain("<table");
  });

  it("subscriptions: pending first, same actions, no table", () => {
    expect(subscriptions.indexOf("Pending payments")).toBeLessThan(
      subscriptions.indexOf('title="Pharmacies"'),
    );
    expect(subscriptions).toContain("verifySubscriptionPaymentFormAction");
    expect(subscriptions).toContain("setSubscriptionEndFormAction");
    expect(subscriptions).toContain('name="newEndDate"');
    expect(subscriptions).not.toContain("<table");
    expect(subscriptionsPage).toContain("annotateSubscriptions");
  });

  it("audit and settings are card rows with short wording", () => {
    expect(auditPage).not.toContain("<table");
    expect(auditPage).toContain("subscription_end_changed");
    expect(settingsPage).toContain("PLAN_ORDER");
    expect(settingsPage).not.toContain("Phase 8 proposal");
  });
});
