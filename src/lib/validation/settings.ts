import { z } from "zod";
import { bdPhone } from "@/lib/validation/onboarding";

/**
 * Server-side validation for the Settings page. Client forms use the
 * same rules, but the server re-checks everything — browser
 * validation is never trusted as security.
 */

/** Pharmacy profile: the Owner edits the organization's name/phone/address. */
export const pharmacyProfileSchema = z.object({
  pharmacyName: z.string().trim().min(2, "Enter your pharmacy name").max(120),
  phone: bdPhone,
  address: z.string().trim().min(5, "Enter your pharmacy address").max(300),
});

export type PharmacyProfileFormValues = z.infer<typeof pharmacyProfileSchema>;

/** My account: the signed-in user edits their own display name. */
export const accountNameSchema = z.object({
  fullName: z.string().trim().min(2, "Enter your name").max(120),
});

export type AccountNameFormValues = z.infer<typeof accountNameSchema>;
