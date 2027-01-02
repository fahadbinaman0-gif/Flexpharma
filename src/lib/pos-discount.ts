/** Percent discount for POS: taka amount from subtotal, 2dp. */
export const DISCOUNT_PERCENT_CHIPS = [5, 7, 10] as const;

export function percentDiscountAmount(subtotal: number, percent: number): number {
  if (!Number.isFinite(subtotal) || !Number.isFinite(percent)) return 0;
  const pct = Math.min(100, Math.max(0, percent));
  return Math.round(Math.max(0, subtotal) * pct) / 100;
}
