import { z } from "zod";

/**
 * Branch validation (Phase 12).
 * Client-side form validation only — the server action re-checks every
 * rule, and the database CHECKs the phone format again. Browser
 * validation is never trusted as security.
 *
 * The helpers end with .nullable().optional() (the same pattern as
 * expenses.ts): the input and output types then match, so the form's
 * z.input type and the resolver's output type agree.
 */

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((value) => (value === "" ? null : value))
    .nullable()
    .optional();

/** Bangladesh mobile: 01XXXXXXXXX or +8801XXXXXXXXX (same as auth). */
const optionalBdPhone = z
  .string()
  .trim()
  .transform((value) => (value === "" ? null : value))
  .nullable()
  .optional()
  .refine(
    (value) =>
      value === null ||
      value === undefined ||
      /^(\+8801|01)[3-9]\d{8}$/.test(value),
    { message: "Enter a valid Bangladesh mobile number, e.g. 01712345678" },
  );

export const branchSchema = z.object({
  name: z.string().trim().min(1, "Enter the branch name").max(100),
  address: optionalText(500),
  phone: optionalBdPhone,
});

export type BranchFormValues = z.input<typeof branchSchema>;
