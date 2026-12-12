/**
 * Below-cost sale detection — pure, shared by the POS screen and the
 * sale-history reads.
 *
 * "Cost" here means the batch purchase price: what this pharmacy paid
 * for the batch the units come from (FEFO at the counter, the recorded
 * batch on a completed sale). A line is below cost when the price the
 * customer actually pays per unit — after the sale discount's share
 * of that line — is less than the batch purchase price per unit.
 *
 * The discount is sale-level, not per-line, so its share is split
 * across lines in proportion to each line's subtotal: a ৳100 discount
 * on a ৳400 + ৳100 sale takes ৳80 off the first line and ৳20 off the
 * second. A line whose batch has no purchase price recorded (null,
 * or 0 — the database default when no price was entered) never
 * warns: unknown cost is not a loss, and a false alarm at the
 * counter is worse than a missed one.
 *
 * Money is compared in whole paisa (integer cents) so a floating
 * point wobble can never turn an at-cost sale into a warning.
 * Selling exactly at cost is NOT below cost.
 */

export type BelowCostLineInput = {
  /** Cart medicine id at POS, sale-item id in history — only used to join back. */
  id: string;
  quantity: number;
  /** Selling price per unit actually charged for this line. */
  unitPrice: number;
  /** Batch purchase price per unit, or null when not recorded. */
  purchasePrice: number | null;
};

export type BelowCostLine = BelowCostLineInput & {
  /** Price per unit actually kept after the discount share. */
  effectiveUnitPrice: number;
  /** Money lost on this line: (purchasePrice - effectiveUnitPrice) * quantity. */
  loss: number;
};

function toCents(amount: number): number {
  return Math.round(amount * 100);
}

/**
 * The lines of a sale that sell below their batch purchase price,
 * after the sale-level discount is shared across lines by subtotal.
 * Returns only the flagged lines, each with its effective price and
 * loss; an empty array means nothing is below cost.
 */
export function findBelowCostLines(
  lines: BelowCostLineInput[],
  discount: number,
): BelowCostLine[] {
  const lineCents = lines.map((line) => toCents(line.quantity * line.unitPrice));
  const subtotalCents = lineCents.reduce((sum, cents) => sum + cents, 0);
  // The RPC refuses a discount above the subtotal, but clamp anyway
  // so a stale or offline figure can never flip the sign.
  const discountCents = Math.max(
    0,
    Math.min(toCents(discount), subtotalCents),
  );
  const flagged: BelowCostLine[] = [];
  lines.forEach((line, index) => {
    const purchasePrice = line.purchasePrice;
    if (purchasePrice === null || !(purchasePrice > 0)) return;
    const cents = lineCents[index];
    const shareCents =
      subtotalCents > 0
        ? Math.round((discountCents * cents) / subtotalCents)
        : 0;
    const effectiveCents = cents - shareCents;
    const costCents = toCents(purchasePrice * line.quantity);
    if (effectiveCents >= costCents) return;
    flagged.push({
      ...line,
      effectiveUnitPrice: effectiveCents / line.quantity / 100,
      loss: (costCents - effectiveCents) / 100,
    });
  });
  return flagged;
}

/** Total money lost across the flagged lines of a sale. */
export function belowCostTotalLoss(flagged: { loss: number }[]): number {
  return Math.round(flagged.reduce((sum, line) => sum + line.loss, 0) * 100) / 100;
}
