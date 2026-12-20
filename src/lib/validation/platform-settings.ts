import { z } from "zod";

/**
 * Platform settings validation (Developer Panel Step 5).
 * Editable: trial_days (1–90), subscription_period_days (1–365) and
 * the four plan prices in whole taka (1–100,000; owner 2026-12-19 —
 * editing a price updates every price surface for new payments).
 */

export const platformSettingKeySchema = z.enum([
  "trial_days",
  "subscription_period_days",
  "plan_price_starter",
  "plan_price_standard",
  "plan_price_professional",
  "plan_price_business",
]);

export type PlatformSettingKey = z.infer<typeof platformSettingKeySchema>;

const SETTING_RANGES: Record<PlatformSettingKey, { min: number; max: number }> = {
  trial_days: { min: 1, max: 90 },
  subscription_period_days: { min: 1, max: 365 },
  plan_price_starter: { min: 1, max: 100000 },
  plan_price_standard: { min: 1, max: 100000 },
  plan_price_professional: { min: 1, max: 100000 },
  plan_price_business: { min: 1, max: 100000 },
};

export const platformSettingSchema = z
  .object({
    key: platformSettingKeySchema,
    value: z
      .union([z.string(), z.number()])
      .transform((value) => (typeof value === "number" ? value : Number(value)))
      .refine((value) => Number.isInteger(value), {
        message: "Enter a whole number",
      }),
  })
  .refine((data) => {
    const range = SETTING_RANGES[data.key];
    return data.value >= range.min && data.value <= range.max;
  }, {
    message: "Value is outside the allowed range for this setting",
  });

export type PlatformSettingFormValues = z.input<typeof platformSettingSchema>;

export function settingRange(key: PlatformSettingKey): { min: number; max: number } {
  return SETTING_RANGES[key];
}
