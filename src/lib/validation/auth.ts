import { z } from "zod";

/**
 * Client-side form validation only (Phase 1).
 * The same rules will be re-checked on the server in Phase 2 —
 * browser validation is never trusted as security.
 */

const email = z.email("Enter a valid email address");

const password = z
  .string()
  .min(8, "Password must be at least 8 characters long");

/** Bangladesh mobile: 01XXXXXXXXX or +8801XXXXXXXXX. */
const bdPhone = z
  .string()
  .trim()
  .regex(
    /^(\+8801|01)[3-9]\d{8}$/,
    "Enter a valid Bangladesh mobile number, e.g. 01712345678",
  );

export const loginSchema = z.object({
  email,
  password: z.string().min(1, "Enter your password"),
});

export type LoginFormValues = z.infer<typeof loginSchema>;

export const registerSchema = z
  .object({
    fullName: z.string().trim().min(2, "Enter your full name"),
    pharmacyName: z.string().trim().min(2, "Enter your pharmacy name"),
    phone: bdPhone,
    email,
    password,
    confirmPassword: z.string().min(1, "Confirm your password"),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

export type RegisterFormValues = z.infer<typeof registerSchema>;
