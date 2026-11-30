import { z } from "zod";

/**
 * Supplier, purchase and payment validation (Phase 4).
 * Client-side form validation only — the server actions and the
 * database RPCs re-check every rule. Browser validation is never
 * trusted as security.
 *
 * Money: all amounts are decimal text / numbers validated to at most
 * 2 fraction digits and stored as PostgreSQL NUMERIC — never with
 * JavaScript floating-point maths. Totals are computed inside the
 * database RPCs, not here.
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
  .refine((value) => Math.round(value * 100) === value * 100, {
    message: "Use at most 2 decimal places",
  });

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

const wholeUnits = z
  .union([z.string(), z.number()])
  .transform((value) => (typeof value === "number" ? value : Number(value)))
  .refine((value) => Number.isInteger(value) && value > 0, {
    message: "Enter a whole number more than zero",
  });

export const supplierSchema = z.object({
  name: z.string().trim().min(1, "Enter the supplier name").max(200),
  phone: optionalText(30),
  contactPerson: optionalText(200),
  address: optionalText(500),
});

export type SupplierFormValues = z.input<typeof supplierSchema>;

export const purchaseItemSchema = z.object({
  medicineId: z.string().uuid("Choose a medicine"),
  batchNo: z.string().trim().min(1, "Enter the batch number").max(100),
  expiryDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Enter the expiry date")
    .refine((value) => !Number.isNaN(Date.parse(`${value}T00:00:00Z`)), {
      message: "Enter a valid expiry date",
    }),
  quantity: wholeUnits,
  purchasePrice: moneyAmount,
  sellingPrice: moneyAmount,
});

export const purchaseSchema = z.object({
  supplierId: z.string().uuid("Choose a supplier"),
  branchId: z.string().uuid("Choose a branch"),
  invoiceNo: z.string().trim().min(1, "Enter the invoice number").max(100),
  items: z
    .array(purchaseItemSchema)
    .min(1, "Add at least one item"),
});

export type PurchaseFormValues = z.input<typeof purchaseSchema>;
export type PurchaseItemValue = z.output<typeof purchaseItemSchema>;

/**
 * Map validated purchase items to the shape the `create_purchase_draft`
 * RPC reads. The form uses camelCase (medicineId, batchNo...); the RPC
 * reads snake_case (medicine_id, batch_no...). Passing camelCase
 * straight through made every purchase fail the same way the POS sale
 * did ("Medicine not found", found live 2026-11-29).
 */
export function purchaseItemsToRpc(
  items: PurchaseItemValue[],
): {
  medicine_id: string;
  batch_no: string;
  expiry_date: string;
  quantity: number;
  purchase_price: number;
  selling_price: number;
}[] {
  return items.map((item) => ({
    medicine_id: item.medicineId,
    batch_no: item.batchNo,
    expiry_date: item.expiryDate,
    quantity: item.quantity,
    purchase_price: item.purchasePrice,
    selling_price: item.sellingPrice,
  }));
}

export const purchasePaymentSchema = z.object({
  purchaseId: z.string().uuid("Choose a purchase"),
  method: z.enum(["cash", "bkash", "nagad", "card", "other"]),
  amount: positiveMoneyAmount,
  note: optionalText(500),
});

export type PurchasePaymentFormValues = z.input<typeof purchasePaymentSchema>;

/** Line total for one purchase item (display only — the RPC computes it). */
export function lineTotal(quantity: number, purchasePrice: number): number {
  return Math.round(quantity * purchasePrice * 100) / 100;
}
