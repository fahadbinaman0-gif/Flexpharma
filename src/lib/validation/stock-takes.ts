import { z } from "zod";

/**
 * Stock-take validation. Client-side checks only — the server
 * actions and the database re-check every rule.
 */

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((value) => (value === "" ? null : value))
    .nullable()
    .optional();

export const stockTakeSchema = z.object({
  name: optionalText(120),
  note: optionalText(1000),
});

/** A counted quantity: a whole number of units, zero allowed. */
export const countedQtySchema = z
  .union([z.string(), z.number()])
  .transform((value) =>
    typeof value === "number" ? value : Number(value),
  )
  .refine(
    (value) => Number.isInteger(value) && value >= 0 && value <= 1_000_000,
    { message: "Counted quantity must be a whole number, zero or more" },
  );
