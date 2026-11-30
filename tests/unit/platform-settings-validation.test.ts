import { describe, expect, it } from "vitest";
import {
  platformSettingSchema,
  settingRange,
} from "@/lib/validation/platform-settings";

describe("Step 5 platform settings validation", () => {
  it("accepts trial_days 14 and period 30", () => {
    expect(
      platformSettingSchema.safeParse({ key: "trial_days", value: 14 }).success,
    ).toBe(true);
    expect(
      platformSettingSchema.safeParse({
        key: "subscription_period_days",
        value: 30,
      }).success,
    ).toBe(true);
  });

  it("accepts string numbers from the form", () => {
    const parsed = platformSettingSchema.safeParse({
      key: "trial_days",
      value: "15",
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data.value).toBe(15);
  });

  it("rejects values outside the ranges", () => {
    expect(
      platformSettingSchema.safeParse({ key: "trial_days", value: 0 }).success,
    ).toBe(false);
    expect(
      platformSettingSchema.safeParse({ key: "trial_days", value: 91 }).success,
    ).toBe(false);
    expect(
      platformSettingSchema.safeParse({
        key: "subscription_period_days",
        value: 366,
      }).success,
    ).toBe(false);
  });

  it("rejects fractions and unknown keys", () => {
    expect(
      platformSettingSchema.safeParse({ key: "trial_days", value: 14.5 }).success,
    ).toBe(false);
    expect(
      platformSettingSchema.safeParse({ key: "plan_price", value: 499 }).success,
    ).toBe(false);
  });

  it("reports the ranges", () => {
    expect(settingRange("trial_days")).toEqual({ min: 1, max: 90 });
    expect(settingRange("subscription_period_days")).toEqual({
      min: 1,
      max: 365,
    });
  });
});
