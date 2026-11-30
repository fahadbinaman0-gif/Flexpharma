import { z } from "zod";

/**
 * Platform settings validation (Developer Panel Step 5).
 * Only the two settings the platform actually runs on are editable:
 * trial_days (1–90) and subscription_period_days (1–365).
 * Plan prices stay a Phase 8 decision and are not editable here.
 */

export const platformSettingKeySchema = z.enum([
  "trial_days",
  "subscription_period_days",
]);

export type PlatformSettingKey = z.infer<typeof platformSettingKeySchema>;

const SETTING_RANGES: Record<PlatformSettingKey, { min: number; max: number }> = {
  trial_days: { min: 1, max: 90 },
  subscription_period_days: { min: 1, max: 365 },
};

export const platformSettingSchema = z
  .object({
    key: platformSettingKeySchema,
    value: z
      .union([z.string(), z.number()])
      .transform((value) => (typeof value === "number" ? value : Number(value)))
      .refine((value) => Number.isInteger(value), {
        message: "Enter a whole number of days",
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
