import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  ageDays,
  ageLabel,
  expiryFraction,
  monthlyBuckets,
  planDistribution,
} from "@/lib/admin/display";

/**
 * Developer Panel improve-more (owner, 2026-12-19): hero numbers,
 * plan/signup/revenue bars, quick actions, expandable pharmacy
 * cards, pending age + expiry bars — all from already-fetched rows.
 */
const read = (relative: string) =>
  readFileSync(path.resolve(__dirname, relative), "utf8");
const overview = read("../../src/components/admin/admin-overview.tsx");
const overviewPage = read("../../src/app/(admin)/admin/page.tsx");
const pharmacyList = read("../../src/components/admin/admin-pharmacy-list.tsx");
const subscriptions = read("../../src/components/admin/admin-subscriptions.tsx");

const NOW = new Date("2026-12-19T06:00:00Z");

describe("admin improve helpers", () => {
  it("plan distribution counts every plan including zero", () => {
    const dist = planDistribution(["starter", "professional", "professional", null]);
    expect(dist.map((d) => [d.label, d.count])).toEqual([
      ["Starter", 1],
      ["Standard", 0],
      ["Professional", 2],
      ["Business", 0],
    ]);
  });

  it("monthly buckets sum the last 6 Dhaka months", () => {
    const buckets = monthlyBuckets(
      [
        { date: "2026-12-10T00:00:00Z", value: 1499 },
        { date: "2026-12-01T00:00:00Z", value: 499 },
        { date: "2026-10-15T00:00:00Z", value: 799 },
        { date: "2025-01-15T00:00:00Z", value: 9999 },
      ],
      NOW,
    );
    expect(buckets).toHaveLength(6);
    expect(buckets[5].total).toBe(1998);
    expect(buckets[3].total).toBe(799);
    expect(buckets[0].total).toBe(0);
  });

  it("age and expiry helpers", () => {
    expect(ageDays("2026-12-19T00:00:00Z", NOW)).toBe(0);
    expect(ageDays("2026-12-16T00:00:00Z", NOW)).toBe(3);
    expect(ageLabel(0)).toBe("Today");
    expect(ageLabel(1)).toBe("Yesterday");
    expect(ageLabel(4)).toBe("4 days ago");
    expect(expiryFraction("locked", 0)).toBe(0);
    expect(expiryFraction("grace", 7)).toBe(1);
    expect(expiryFraction("active", 15)).toBe(0.5);
    expect(expiryFraction("active", 90)).toBe(1);
  });

  it("overview wires charts, quick actions and recent pharmacies", () => {
    expect(overview).toContain("Quick actions");
    expect(overview).toContain("planDistribution");
    expect(overview).toContain("signupsByMonth");
    expect(overview).toContain("revenueByMonth");
    expect(overview).toContain("Recent pharmacies");
    expect(overviewPage).toContain("listPharmacies");
    expect(overviewPage).toContain("monthlyBuckets");
  });

  it("pharmacy cards expand with contact actions", () => {
    expect(pharmacyList).toContain("aria-expanded");
    expect(pharmacyList).toContain("tel:");
    expect(pharmacyList).toContain("mailto:");
  });

  it("subscriptions show pending age and expiry bar, actions unchanged", () => {
    expect(subscriptions).toContain("ageLabel(payment.ageDays)");
    expect(subscriptions).toContain("expiryFraction");
    expect(subscriptions).toContain("verifySubscriptionPaymentFormAction");
    expect(subscriptions).toContain("setSubscriptionEndFormAction");
  });
});
