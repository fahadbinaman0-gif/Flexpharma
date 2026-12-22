import { z } from "zod";

/**
 * Expense validation (Phase 6).
 * Client-side form validation only — the server action and the
 * database re-check every rule. Browser validation is never trusted
 * as security.
 *
 * Money: amounts are decimal text / numbers validated to at most 2
 * fraction digits and stored as PostgreSQL NUMERIC — never with
 * JavaScript floating-point maths.
 */

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((value) => (value === "" ? null : value))
    .nullable()
    .optional();

/** Positive amount with at most 2 fraction digits. */
const positiveMoneyAmount = z
  .union([z.string(), z.number()])
  .transform((value) => (typeof value === "number" ? value : Number(value)))
  .refine((value) => Number.isFinite(value) && value > 0, {
    message: "Enter an amount more than 0",
  })
  .refine((value) => Math.abs(value * 100 - Math.round(value * 100)) < 1e-9, {
    message: "Use at most 2 decimal places",
  });

export const expenseCategorySchema = z.enum([
  "rent",
  "utilities",
  "salaries",
  "transport",
  "maintenance",
  "marketing",
  "other",
]);

export type ExpenseCategoryValue = z.infer<typeof expenseCategorySchema>;

export const expenseSchema = z.object({
  branchId: z.string().uuid("Choose a branch"),
  category: expenseCategorySchema,
  amount: positiveMoneyAmount,
  expenseDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Enter the date")
    .refine((value) => !Number.isNaN(Date.parse(`${value}T00:00:00Z`)), {
      message: "Enter a valid date",
    }),
  note: optionalText(500),
});

export type ExpenseFormValues = z.input<typeof expenseSchema>;
