import { z } from "zod";
import { ADJUSTMENT_REASONS } from "@/lib/inventory/adjustment-reasons";

/**
 * Medicine, batch and stock-adjustment validation (Phase 3).
 * Client-side form validation only — the server actions re-check every
 * rule, and the database enforces the hard limits (prices >= 0,
 * quantity >= 0, batch uniqueness). Browser validation is never
 * trusted as security.
 *
 * Money: prices are entered as decimal text and stored as PostgreSQL
 * NUMERIC — never with JavaScript floating-point maths.
 */

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((value) => (value === "" ? null : value))
    .nullable()
    .optional();

/** Decimal text with at most 2 fraction digits, >= 0, as a number. */
const moneyAmount = z
  .union([z.string(), z.number()])
  .transform((value) => (typeof value === "number" ? value : Number(value)))
  .refine((value) => Number.isFinite(value) && value >= 0, {
    message: "Enter a price of 0 or more",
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

/**
 * A selling price: decimal text with at most 2 fraction digits, above
 * ৳0. A batch saved with a 0 selling price shows ৳0.00 at POS — that
 * is how the Amotid batch ended up priceless — so a selling price of
 * 0 is refused both when a batch is added and when its price is
 * changed afterwards. (A purchase price of 0 stays allowed: a free
 * item can still be bought in.)
 */
const positiveMoney = moneyAmount.refine((value) => value > 0, {
  message: "Enter a selling price above ৳0",
});

/** Minimum stock level for a medicine: 0 or more whole units. */
const minStockUnits = z
  .union([z.string(), z.number()])
  .transform((value) => (typeof value === "number" ? value : Number(value)))
  .refine((value) => Number.isInteger(value) && value >= 0, {
    message: "Enter a whole number of 0 or more",
  });

/**
 * A real calendar date in YYYY-MM-DD form. Date.parse alone is not
 * enough — it rolls "2027-02-30" over to 2 March instead of
 * refusing it — so the parts are checked against the date they make.
 */
const dateString = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Enter the expiry date")
  .refine(
    (value) => {
      const [year, month, day] = value.split("-").map(Number);
      const date = new Date(Date.UTC(year, month - 1, day));
      return (
        date.getUTCFullYear() === year &&
        date.getUTCMonth() === month - 1 &&
        date.getUTCDate() === day
      );
    },
    { message: "Enter a valid expiry date" },
  );

export const medicineSchema = z.object({
  brandName: z.string().trim().min(1, "Enter the brand name").max(200),
  genericName: optionalText(200),
  strength: optionalText(100),
  dosageForm: optionalText(100),
  manufacturer: optionalText(200),
  barcode: optionalText(100),
  packSize: optionalText(100),
  unit: optionalText(100),
  // The level at or below which stock counts as low. Default 10 keeps
  // the old hard-coded 1–10 rule for medicines saved before R3.
  minStock: minStockUnits.default(10),
});

export type MedicineFormValues = z.input<typeof medicineSchema>; // input type: transforms run inside the resolver, so the form sees pre-transform values

export const batchSchema = z.object({
  medicineId: z.string().uuid("Choose a medicine"),
  branchId: z.string().uuid("Choose a branch"),
  batchNo: z.string().trim().min(1, "Enter the batch number").max(100),
  expiryDate: dateString,
  purchasePrice: moneyAmount,
  sellingPrice: positiveMoney,
  quantity: wholeUnits,
});

export type BatchFormValues = z.input<typeof batchSchema>; // input type — see above

export const adjustmentSchema = z.object({
  batchId: z.string().uuid("Choose a batch"),
  type: z.enum(["ADJUSTMENT_IN", "ADJUSTMENT_OUT", "DAMAGE", "EXPIRED"]),
  quantity: wholeUnits,
  // Reason-coded adjustments (migration 0043): every manual
  // adjustment must carry one reason from the fixed list. Required
  // here AND in the adjust_stock() RPC — client validation is never
  // trusted as security. An "other" adjustment may still carry a
  // short optional note (the note field below).
  reason: z.enum(ADJUSTMENT_REASONS, { message: "Choose a reason" }),
  note: optionalText(500),
});

export type AdjustmentFormValues = z.input<typeof adjustmentSchema>; // input type — see above

/** Change a batch's selling price afterwards (see updateBatchPriceAction). */
export const batchPriceSchema = z.object({
  batchId: z.string().uuid("Choose a batch"),
  sellingPrice: positiveMoney,
});

export type BatchPriceFormValues = z.input<typeof batchPriceSchema>; // input type — see above

/**
 * Change a batch's purchase and selling prices together (see the POS
 * edit dialog). The selling price must stay above ৳0; the purchase
 * price may be 0 (a free item can still be bought in).
 */
export const batchPricesSchema = z.object({
  batchId: z.string().uuid("Choose a batch"),
  sellingPrice: positiveMoney,
  purchasePrice: moneyAmount,
});

/**
 * Same pair, for the update action: roles without cost.view
 * (Feature 8) never send a purchase price, and the server keeps
 * the recorded one — so the field is optional here, while the
 * dialog's own schema above still requires it when shown.
 */
export const batchPricesUpdateSchema = z.object({
  batchId: z.string().uuid("Choose a batch"),
  sellingPrice: positiveMoney,
  purchasePrice: moneyAmount.optional(),
  // Batch edit (2026-12-20): quantity and expiry editable from the
  // POS dialog. Optional so older payloads still validate; the
  // dialog always sends both. Quantity 0 is allowed (stock cleared
  // through the ledger, never a direct write).
  quantity: minStockUnits.optional(),
  expiryDate: dateString.optional(),
});

/**
 * Edit a medicine and its batches from the POS counter
 * (see updatePosMedicineAction): the medicine fields plus one
 * price pair per batch, keyed by batch id.
 */
export const posMedicineEditSchema = medicineSchema.extend({
  medicineId: z.string().uuid("Choose a medicine"),
  batches: z.record(
    z.string(),
    z.object({
      sellingPrice: positiveMoney,
      purchasePrice: moneyAmount,
      quantity: minStockUnits,
      expiryDate: dateString,
    }),
  ),
});

export type PosMedicineEditValues = z.input<typeof posMedicineEditSchema>; // input type — see above

/**
 * Quick add to stock (2026-12-03): one tap on a catalog row opens a
 * small form — quantity, prices, batch number, expiry — and the
 * medicine lands in stock at once. The medicine and branch ids are
 * supplied by the server action, not this form, so they are not here.
 * The same money rules as batchSchema apply: a selling price of ৳0
 * is refused (a ৳0 batch can never be sold at POS), a purchase
 * price of 0 stays allowed.
 */
export const quickAddStockSchema = z.object({
  batchNo: z.string().trim().min(1, "Enter the batch number").max(100),
  expiryDate: dateString,
  purchasePrice: moneyAmount,
  sellingPrice: positiveMoney,
  quantity: wholeUnits,
});

export type QuickAddStockValues = z.input<typeof quickAddStockSchema>;

/** Expiry bucket for a batch (Phase 6 uses the same buckets). */
export function expiryBucket(expiryDate: string | Date): "expired" | "30" | "60" | "90" | "ok" {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const expiry = new Date(expiryDate);
  expiry.setHours(0, 0, 0, 0);
  const days = Math.round(
    (expiry.getTime() - today.getTime()) / (1000 * 60 * 60 * 24),
  );
  if (days < 0) return "expired";
  if (days <= 30) return "30";
  if (days <= 60) return "60";
  if (days <= 90) return "90";
  return "ok";
}

/**
 * Last day of a month as YYYY-MM-DD. Medicine expiry is printed as
 * month + year on the box, so the month/year picker stores the last
 * day of the chosen month — a batch expiring "Dec 2028" stays
 * sellable through 31 Dec 2028. Computed in UTC so no timezone
 * shifts it by a day (Date.UTC(y, m, 0) is the last day of month m).
 */
export function expiryLastDayOfMonth(year: number, month: number): string {
  return new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
}

export type ExpiryParts = { month: string; year: string };

/**
 * Month + year expiry picking: applies one part change to the parts
 * picked so far and returns the parts to keep plus the YYYY-MM-DD
 * value ("" until both are picked). The parts are kept separately
 * from the value on purpose: a half-picked expiry (month chosen, year
 * not yet) must stay visible in the dropdowns — deriving the dropdowns
 * from the value alone snaps a first pick back to "—".
 */
export function expiryPick(
  parts: ExpiryParts,
  change: Partial<ExpiryParts>,
): { parts: ExpiryParts; value: string } {
  const next = { ...parts, ...change };
  if (!next.month || !next.year) return { parts: next, value: "" };
  return {
    parts: next,
    value: expiryLastDayOfMonth(Number(next.year), Number(next.month)),
  };
}

export type StockStatus = "expired" | "out_of_stock" | "low_stock" | "in_stock";

/**
 * Stock status of one batch, from its quantity, its medicine's minimum
 * stock level and its expiry date. Expired wins over everything — an
 * expired batch is never sellable, however many units it holds. The
 * same rule lives in report_stock_summary (migration 0022) and drives
 * both the dashboard donut and the inventory table.
 */
export function stockStatus(
  quantity: number,
  minStock: number,
  expiryDate: string,
  todayISO: string,
): StockStatus {
  if (expiryDate < todayISO) return "expired";
  if (quantity <= 0) return "out_of_stock";
  if (quantity <= minStock) return "low_stock";
  return "in_stock";
}

/** FEFO ordering for batches already loaded in memory (pure, unit-tested). */
export type FefoBatchLike = {
  batch_no: string;
  expiry_date: string;
  quantity_on_hand: number;
  created_at: string;
};

export function sortFefo(batches: FefoBatchLike[]): FefoBatchLike[] {
  return [...batches]
    .filter((b) => b.quantity_on_hand > 0 && b.expiry_date >= new Date().toISOString().slice(0, 10))
    .sort((a, b) => {
      if (a.expiry_date !== b.expiry_date) {
        return a.expiry_date < b.expiry_date ? -1 : 1;
      }
      return a.created_at < b.created_at ? -1 : 1;
    });
}
