import { z } from "zod";

/**
 * Sale validation (Phase 5).
 * Client-side form validation only — the server actions and the
 * database RPCs re-check every rule. Browser validation is never
 * trusted as security.
 *
 * Money: all amounts are decimal text / numbers validated to at most
 * 2 fraction digits and stored as PostgreSQL NUMERIC — never with
 * JavaScript floating-point maths. Totals are computed inside the
 * database RPC, not here. The unit price comes from the batch's
 * selling price in the database, never from the browser.
 */

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((value) => (value === "" ? null : value))
    .nullable()
    .optional();

/** Decimal amount with at most 2 fraction digits, >= 0. */
const moneyAmount = z
  .union([z.string(), z.number()])
  .transform((value) => (typeof value === "number" ? value : Number(value)))
  .refine((value) => Number.isFinite(value) && value >= 0, {
    message: "Enter an amount of 0 or more",
  })
  .refine((value) => Math.abs(value * 100 - Math.round(value * 100)) < 1e-9, {
    message: "Use at most 2 decimal places",
  });

const wholeUnits = z
  .union([z.string(), z.number()])
  .transform((value) => (typeof value === "number" ? value : Number(value)))
  .refine((value) => Number.isInteger(value) && value > 0, {
    message: "Enter a whole number more than zero",
  });

export const paymentMethodSchema = z.enum([
  "cash",
  "bkash",
  "nagad",
  "card",
  "other",
]);

export type PaymentMethodValue = z.infer<typeof paymentMethodSchema>;

export const saleItemSchema = z.object({
  medicineId: z.string().uuid("Choose a medicine"),
  quantity: wholeUnits,
});

export const saleSchema = z.object({
  branchId: z.string().uuid("Choose a branch"),
  items: z.array(saleItemSchema).min(1, "Add at least one item"),
  discount: moneyAmount,
  paymentMethod: paymentMethodSchema,
  paidAmount: moneyAmount,
  customerName: optionalText(200),
  customerPhone: optionalText(30),
  customerId: z
    .string()
    .trim()
    .transform((value) => (value === "" ? null : value))
    .nullable()
    .optional()
    .refine(
      (value) => value === null || value === undefined || /^[0-9a-f-]{36}$/i.test(value),
      { message: "Choose a customer" },
    ),
});

export type SaleFormValues = z.input<typeof saleSchema>;
export type SaleItemValue = z.output<typeof saleItemSchema>;

/**
 * Map validated sale items to the shape the `create_sale` RPC reads.
 * The form uses camelCase (medicineId); the RPC reads snake_case
 * (medicine_id). Passing camelCase straight through made every sale
 * fail with "Medicine not found in your pharmacy" — the RPC saw a
 * null medicine id (found live 2026-11-29).
 */
export function saleItemsToRpc(
  items: SaleItemValue[],
): { medicine_id: string; quantity: number }[] {
  return items.map((item) => ({
    medicine_id: item.medicineId,
    quantity: item.quantity,
  }));
}

/**
 * Cart line total for display only — the RPC computes the real total
 * from the batch selling prices. Never send this to the server as a
 * total.
 */
export function saleLineTotal(quantity: number, unitPrice: number): number {
  return Math.round(quantity * unitPrice * 100) / 100;
}
