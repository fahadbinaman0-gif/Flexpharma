import { z } from "zod";

/**
 * Return validation (Phase 14).
 * Client-side form validation only — the server actions and the
 * database RPCs re-check every rule. Browser validation is never
 * trusted as security.
 *
 * Money: refund amounts are computed inside the database RPCs from
 * the sold/bought unit prices — never from browser-sent numbers.
 * The browser only sends which lines to return and how many units.
 */

const wholeUnits = z
  .union([z.string(), z.number()])
  .transform((value) => (typeof value === "number" ? value : Number(value)))
  .refine((value) => Number.isInteger(value) && value > 0, {
    message: "Enter a whole number more than zero",
  });

export const returnConditionSchema = z.enum(["good", "damaged"]);

export type ReturnConditionValue = z.infer<typeof returnConditionSchema>;

export const saleReturnItemSchema = z.object({
  saleItemId: z.string().uuid("Choose a sale item"),
  quantity: wholeUnits,
});

export const saleReturnSchema = z.object({
  saleId: z.string().uuid("Choose a sale"),
  items: z
    .array(saleReturnItemSchema)
    .min(1, "Choose at least one item")
    .refine(
      (items) =>
        new Set(items.map((i) => i.saleItemId)).size === items.length,
      { message: "Each item can be returned only once" },
    ),
  condition: returnConditionSchema,
});

export type SaleReturnFormValues = z.input<typeof saleReturnSchema>;
export type SaleReturnItemValue = z.output<typeof saleReturnItemSchema>;

export const purchaseReturnItemSchema = z.object({
  purchaseItemId: z.string().uuid("Choose a purchase item"),
  quantity: wholeUnits,
});

export const purchaseReturnSchema = z.object({
  purchaseId: z.string().uuid("Choose a purchase"),
  items: z
    .array(purchaseReturnItemSchema)
    .min(1, "Choose at least one item")
    .refine(
      (items) =>
        new Set(items.map((i) => i.purchaseItemId)).size === items.length,
      { message: "Each item can be returned only once" },
    ),
});

export type PurchaseReturnFormValues = z.input<typeof purchaseReturnSchema>;
export type PurchaseReturnItemValue = z.output<
  typeof purchaseReturnItemSchema
>;

/**
 * Map validated return items to the shape the RPCs read.
 * The forms use camelCase (saleItemId); the RPCs read snake_case
 * (sale_item_id). Passing camelCase straight through made the
 * Phase 5 sales fail the same way — the RPC saw a null id (found
 * live 2026-11-29).
 */
export function saleReturnItemsToRpc(
  items: SaleReturnItemValue[],
): { sale_item_id: string; quantity: number }[] {
  return items.map((item) => ({
    sale_item_id: item.saleItemId,
    quantity: item.quantity,
  }));
}

export function purchaseReturnItemsToRpc(
  items: PurchaseReturnItemValue[],
): { purchase_item_id: string; quantity: number }[] {
  return items.map((item) => ({
    purchase_item_id: item.purchaseItemId,
    quantity: item.quantity,
  }));
}
