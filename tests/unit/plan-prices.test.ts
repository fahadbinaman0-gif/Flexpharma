import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  defaultPlanPrices,
  mergePlanPrices,
} from "@/lib/subscriptions/plans";
import { platformSettingSchema } from "@/lib/validation/platform-settings";

/**
 * Editable plan prices (owner, 2026-12-19): edit in Developer
 * Panel Settings, every price surface updates; PLANS fallback when
 * a setting row is missing/invalid (safe pre-migration).
 */
const read = (relative: string) =>
  readFileSync(path.resolve(__dirname, relative), "utf8");

describe("plan prices merge", () => {
  it("falls back to PLANS prices with no rows", () => {
    expect(mergePlanPrices([])).toEqual(defaultPlanPrices());
    expect(defaultPlanPrices()).toEqual({
      starter: 499,
      standard: 799,
      professional: 1499,
      business: 2499,
    });
  });

  it("uses edited rows and ignores invalid ones", () => {
    const prices = mergePlanPrices([
      { key: "plan_price_starter", value: 599 },
      { key: "plan_price_business", value: "2999" },
      { key: "plan_price_standard", value: 0 },
      { key: "plan_price_professional", value: 12.5 },
      { key: "trial_days", value: 14 },
    ]);
    expect(prices.starter).toBe(599);
    expect(prices.business).toBe(2999);
    expect(prices.standard).toBe(799);
    expect(prices.professional).toBe(1499);
  });
});

describe("plan price validation", () => {
  it("accepts whole taka in range, refuses the rest", () => {
    expect(
      platformSettingSchema.safeParse({
        key: "plan_price_starter",
        value: "599",
      }).success,
    ).toBe(true);
    for (const value of ["0", "-5", "100001", "12.5", "abc"]) {
      expect(
        platformSettingSchema.safeParse({
          key: "plan_price_starter",
          value,
        }).success,
      ).toBe(false);
    }
  });
});

describe("plan price surfaces", () => {
  it("landing, pricing and subscription read the editable prices", () => {
    const landing = read("../../src/app/(public)/page.tsx");
    const pricing = read("../../src/app/(public)/pricing/page.tsx");
    const section = read(
      "../../src/components/subscriptions/subscription-section.tsx",
    );
    const plans = read(
      "../../src/components/subscriptions/subscription-plans-payment.tsx",
    );
    const form = read(
      "../../src/components/subscriptions/subscription-payment-form.tsx",
    );
    for (const source of [landing, pricing, section]) {
      expect(source).toContain("getPlanPrices");
    }
    expect(landing).not.toContain("priceMonthly");
    expect(pricing).not.toContain("priceMonthly");
    expect(plans).toContain("prices[key]");
    expect(form).toContain("prices[selectedPlan]");
    expect(form).not.toContain("৳499");
  });

  it("admin settings edits prices; migration seeds + audits + public read", () => {
    const settings = read("../../src/app/(admin)/admin/settings/page.tsx");
    expect(settings).toContain('title="Plan prices"');
    expect(settings).not.toContain("Plan prices (fixed)");
    const migration = read(
      "../../supabase/migrations/0049_plan_prices.sql",
    );
    for (const key of [
      "plan_price_starter",
      "plan_price_standard",
      "plan_price_professional",
      "plan_price_business",
    ]) {
      expect(migration).toContain(key);
    }
    expect(migration).toContain("get_plan_prices");
    expect(migration).toContain("log_platform_audit");
    expect(migration).toContain("grant execute on function public.get_plan_prices() to anon, authenticated");
  });
});
