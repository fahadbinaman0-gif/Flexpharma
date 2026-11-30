import { z } from "zod";

/**
 * Server-side validation for Phase 2 flows. Client forms use the same
 * rules, but the server re-checks everything — browser validation is
 * never trusted as security.
 */

const email = z.email("Enter a valid email address");

const bdPhone = z
  .string()
  .trim()
  .regex(
    /^(\+8801|01)[3-9]\d{8}$/,
    "Enter a valid Bangladesh mobile number, e.g. 01712345678",
  );

/** Pharmacy onboarding: create organization + first (default) branch. */
export const createPharmacySchema = z.object({
  pharmacyName: z.string().trim().min(2, "Enter your pharmacy name").max(120),
  phone: bdPhone,
  address: z.string().trim().min(5, "Enter your pharmacy address").max(300),
  branchName: z.string().trim().min(2, "Enter the branch name").max(120),
  branchAddress: z.string().trim().max(300).optional(),
});

export type CreatePharmacyFormValues = z.infer<typeof createPharmacySchema>;

export const forgotPasswordSchema = z.object({ email });

export type ForgotPasswordFormValues = z.infer<typeof forgotPasswordSchema>;

export const resetPasswordSchema = z
  .object({
    password: z.string().min(8, "Password must be at least 8 characters long"),
    confirmPassword: z.string().min(1, "Confirm your new password"),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

export type ResetPasswordFormValues = z.infer<typeof resetPasswordSchema>;
