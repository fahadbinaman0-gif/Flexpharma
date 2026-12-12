/**
 * Reason-coded stock adjustments (migration 0043).
 *
 * Every manual stock adjustment carries one reason from this fixed
 * list — never free text, so reports stay categorised. The reason is
 * stored on the stock_movements row (adjustment_reason) and shown in
 * the batch movement history next to the adjustment.
 *
 * Display rules (see movementReasonLabel):
 *   * adjustment movement + reason set  -> the reason's label
 *   * adjustment movement + no reason   -> "Not recorded" (rows made
 *     before this change; a reason is never invented for an old row)
 *   * purchase / sale / return movement -> "—" (a reason does not
 *     apply; those movements are created by their own flows)
 */

export const ADJUSTMENT_REASONS = [
  "damage",
  "theft",
  "expiry",
  "count_correction",
  "other",
] as const;

export type AdjustmentReason = (typeof ADJUSTMENT_REASONS)[number];

/** The four movement types the manual adjustment form can record. */
export const ADJUSTMENT_MOVEMENT_TYPES = [
  "ADJUSTMENT_IN",
  "ADJUSTMENT_OUT",
  "DAMAGE",
  "EXPIRED",
] as const;

export function isAdjustmentMovementType(type: string): boolean {
  return (ADJUSTMENT_MOVEMENT_TYPES as readonly string[]).includes(type);
}

export function isAdjustmentReason(value: string | null | undefined): value is AdjustmentReason {
  return (
    typeof value === "string" &&
    (ADJUSTMENT_REASONS as readonly string[]).includes(value)
  );
}

/** Labels for the five reasons, in dictionary order. */
export type AdjustmentReasonLabels = Record<AdjustmentReason, string>;

export type MovementReasonLike = {
  type: string;
  adjustment_reason: string | null;
};

/**
 * The reason text for one movement-history row. `labels` are the five
 * reason labels and `notRecorded` the "Not recorded" string, both from
 * the dictionary (EN/BN) — this helper takes them as arguments so it
 * stays pure and unit-testable.
 */
export function movementReasonLabel(
  movement: MovementReasonLike,
  labels: AdjustmentReasonLabels,
  notRecorded: string,
): string {
  if (!isAdjustmentMovementType(movement.type)) return "—";
  if (isAdjustmentReason(movement.adjustment_reason)) {
    return labels[movement.adjustment_reason];
  }
  return notRecorded;
}
