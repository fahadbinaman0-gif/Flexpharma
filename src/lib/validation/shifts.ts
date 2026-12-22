import { z } from "zod";

/**
 * Shift validation (POS, migration 0042). Client-side form
 * validation only — the server actions and the open_shift /
 * close_shift RPCs re-check every rule. Browser validation is never
 * trusted as security.
 *
 * Money: decimal amounts validated to at most 2 fraction digits and
 * >= 0, stored as PostgreSQL NUMERIC — never with JavaScript
 * floating-point maths. Totals are computed inside the database RPC
 * (or the pure src/lib/shifts.ts helpers for the preview), not here.
 */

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

export const openShiftSchema = z.object({
  branchId: z.string().uuid("Choose a branch"),
  openingFloat: moneyAmount,
});

export type OpenShiftValues = z.infer<typeof openShiftSchema>;

export const closeShiftSchema = z.object({
  shiftId: z.string().uuid("Choose a shift"),
  countedCash: moneyAmount,
});

export type CloseShiftValues = z.infer<typeof closeShiftSchema>;
