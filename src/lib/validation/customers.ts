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
  .refine((value) => Math.abs(value * 100 - Math.round(value * 100)) < 1e-9, {
    message: "Use at most 2 decimal places",
  });

export const customerTypeSchema = z.enum(["regular", "credit"]);

export const customerSchema = z.object({
  name: z.string().trim().min(1, "Enter the customer name").max(200),
  phone: optionalText(30),
  address: optionalText(500),
  notes: optionalText(1000),
  customerType: customerTypeSchema.default("regular"),
});

export type CustomerFormValues = z.input<typeof customerSchema>;

/**
 * POS Due sale with a new customer (owner, 2026-12-16): name, phone
 * and address are all required before medicine leaves on credit.
 */
export const dueCustomerSchema = z.object({
  name: z.string().trim().min(1, "Enter the customer name").max(200),
  phone: z
    .string()
    .trim()
    .min(1, "Enter the customer phone")
    .max(30)
    .refine((value) => {
      const digits = value.replace(/\D/g, "");
      const local = digits.startsWith("880")
        ? `0${digits.slice(3)}`
        : digits.startsWith("1")
          ? `0${digits}`
          : digits;
      return /^01[3-9]\d{8}$/.test(local);
    }, "Enter a valid mobile number"),
  address: z.string().trim().min(1, "Enter the customer address").max(500),
});

export type DueCustomerValues = z.infer<typeof dueCustomerSchema>;

export const duePaymentSchema = z.object({
  saleId: z.string().uuid("Choose a sale"),
  method: paymentMethodSchema,
  amount: positiveMoneyAmount,
  note: optionalText(500),
});

export type DuePaymentFormValues = z.input<typeof duePaymentSchema>;
