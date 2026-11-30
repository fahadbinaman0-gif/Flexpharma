import { z } from "zod";

/**
 * Report filter validation (Phase 6).
 * Date ranges come from the URL query string (?from=YYYY-MM-DD&to=...);
 * they are validated server-side before any RPC call. A missing or
 * invalid range falls back to the current month up to today (Dhaka).
 */

const dateString = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a date like 2026-11-01")
  .refine((value) => !Number.isNaN(Date.parse(`${value}T00:00:00Z`)), {
    message: "Enter a valid date",
  });

export const reportRangeSchema = z
  .object({
    from: dateString,
    to: dateString,
    branchId: z.string().uuid().nullable().optional(),
  })
  .refine((value) => value.from <= value.to, {
    message: "The start date must be on or before the end date",
  });

export type ReportRange = z.infer<typeof reportRangeSchema>;

export const expiryBucketSchema = z.enum([
  "all",
  "expired",
  "30",
  "60",
  "90",
  "ok",
]);

export type ExpiryBucket = z.infer<typeof expiryBucketSchema>;

/** First day of the month containing the given YYYY-MM-DD date. */
export function monthStart(dateISO: string): string {
  return `${dateISO.slice(0, 7)}-01`;
}
