import { z } from "zod";
import { bdPhone } from "@/lib/validation/onboarding";
import { todayDhakaISO } from "@/lib/dates";

/**
 * Server-side validation for the Settings page. Client forms use the
 * same rules, but the server re-checks everything — browser
 * validation is never trusted as security.
 */

/**
 * Pharmacy profile: the Owner edits the organization's name, phone,
 * address, drug license, proprietor, email and opening hours. Only
 * name, phone and address are required — the rest are optional and
 * stay blank until the user fills them in. Blank optionals arrive
 * as "" from the form; the action stores them as null.
 */
export const pharmacyProfileSchema = z.object({
  pharmacyName: z.string().trim().min(2, "Enter your pharmacy name").max(120),
  phone: bdPhone,
  address: z.string().trim().min(5, "Enter your pharmacy address").max(300),
  drugLicense: z
    .string()
    .trim()
    .max(50, "Drug license number is too long")
    .optional(),
  proprietor: z
    .string()
    .trim()
    .max(120, "Proprietor name is too long")
    .optional(),
  email: z
    .union([z.literal(""), z.string().trim().email("Enter a valid email")])
    .optional(),
  openingHours: z
    .string()
    .trim()
    .max(120, "Opening hours is too long")
    .optional(),
});

export type PharmacyProfileFormValues = z.infer<typeof pharmacyProfileSchema>;

/**
 * Invoice settings: which lines appear on the invoice. The form
 * sends one checkbox per line; an unchecked box sends nothing, so
 * the action reads presence (=== "on") and validates the complete
 * object here. The defaults live in src/lib/invoice-settings.ts.
 */
export const invoiceSettingsSchema = z.object({
  show_address: z.boolean(),
  show_branch: z.boolean(),
  show_phone: z.boolean(),
  show_drug_license: z.boolean(),
  show_proprietor: z.boolean(),
  show_email: z.boolean(),
  show_qr: z.boolean(),
});

export type InvoiceSettingsFormValues = z.infer<typeof invoiceSettingsSchema>;

/**
 * My account: the signed-in user edits their own personal details.
 * Only the name is required — phone, date of birth, gender and
 * address are optional and stay blank until the user fills them in.
 * The date of birth must be a real past date (checked against today
 * in Dhaka, not UTC, so today's date is never rejected as "future"
 * in the evening). The profile photo is not in this schema: it
 * arrives as a File in the form data and is validated (type, size)
 * in the action before upload.
 */
export const accountProfileSchema = z.object({
  fullName: z.string().trim().min(2, "Enter your name").max(120),
  phone: z
    .union([z.literal(""), bdPhone])
    .optional()
    .transform((value) => (value === "" || value === undefined ? null : value)),
  dateOfBirth: z
    .union([
      z.literal(""),
      z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a valid date of birth"),
    ])
    .optional()
    .transform((value) => (value === "" || value === undefined ? null : value))
    .refine(
      (value) =>
        value === null ||
        (!Number.isNaN(Date.parse(`${value}T00:00:00Z`)) &&
          value <= todayDhakaISO()),
      { message: "Enter a valid date of birth" },
    ),
  gender: z
    .union([z.literal(""), z.enum(["male", "female"])])
    .optional()
    .transform((value) => (value === "" || value === undefined ? null : value)),
  address: z
    .string()
    .trim()
    .max(500, "Address is too long")
    .optional()
    .transform((value) =>
      value === "" || value === undefined ? null : value,
    ),
});

export type AccountProfileFormValues = z.input<typeof accountProfileSchema>;
/** Validated values: blank optionals come through as null. */
export type AccountProfileValues = z.output<typeof accountProfileSchema>;
