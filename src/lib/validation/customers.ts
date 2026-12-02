import { z } from "zod";
import { paymentMethodSchema } from "./sales";

/**
 * Customer validation (Phase 16).
 * Client-side form validation only — the server actions and the
 * database re-check every rule. Browser validation is never trusted
 * as security.
 */

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((value) => (value === "" ? null : value))
    .nullable()
    .optional();

/** Decimal amount with at most 2 fraction digits, > 0. */
const positiveMoneyAmount = z
  .union([z.string(), z.number()])
  .transform((value) => (typeof value === "number" ? value : Number(value)))
  .refine((value) => Number.isFinite(value) && value > 0, {
    message: "Enter an amount more than zero",
  })
  .refine((value) => Math.round(value * 100) === value * 100, {
    message: "Use at most 2 decimal places",
  });

export const customerSchema = z.object({
  name: z.string().trim().min(1, "Enter the customer name").max(200),
  phone: optionalText(30),
  address: optionalText(500),
  notes: optionalText(1000),
});

export type CustomerFormValues = z.input<typeof customerSchema>;

export const duePaymentSchema = z.object({
  saleId: z.string().uuid("Choose a sale"),
  method: paymentMethodSchema,
  amount: positiveMoneyAmount,
  note: optionalText(500),
});

export type DuePaymentFormValues = z.input<typeof duePaymentSchema>;
