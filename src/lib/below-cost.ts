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
  /**
   * Split-batch allocations (Area C2): when a cart line draws on
   * several FEFO batches at different prices, each allocation is
   * judged against its own batch cost. When present this replaces
   * quantity × unitPrice / purchasePrice as the line's truth.
   */
  allocations?: PriceAllocation[];
};

/**
 * One FEFO price tier of a sellable medicine in one branch: the
 * units one batch (or merged same-price batches) contributes, in
 * the order the create_sale RPC consumes them (expiry, then batch
 * created_at, then id). Pure and client-safe — the POS screen, the
 * offline repricer and the server all price a cart line from the
 * same tiers, so the counter total matches the RPC total even when
 * a line splits across batches at different prices (Area C1/C2).
 */
export type PriceTier = {
  batchNo: string;
  expiryDate: string;
  qty: number;
  unitPrice: number;
  /** Batch cost per unit; null = unknown or stripped for the role. */
  purchasePrice: number | null;
};

/** The part of a cart line taken from one tier. */
export type PriceAllocation = {
  quantity: number;
  unitPrice: number;
  purchasePrice: number | null;
  batchNo?: string;
  expiryDate?: string;
  /** True for units beyond stock (offline shortfall, earliest tier). */
  shortfall?: boolean;
};

/**
 * Allocate `quantity` across FEFO tiers exactly as create_sale
 * does: earliest-expiry batch first, each batch up to its stock,
 * per-batch selling price. Units beyond the tiers' stock are the
 * offline shortfall — the RPC (allow_negative) puts them on the
 * earliest unexpired batch, so they price at the first tier.
 */
export function allocationsForQty(
  tiers: PriceTier[],
  quantity: number,
): PriceAllocation[] {
  const wanted = Math.max(0, Math.floor(Number(quantity) || 0));
  if (wanted === 0 || tiers.length === 0) return [];
  const allocations: PriceAllocation[] = [];
  let remaining = wanted;
  for (const tier of tiers) {
    if (remaining <= 0) break;
    const take = Math.min(Math.max(0, tier.qty), remaining);
    if (take <= 0) continue;
    allocations.push({
      quantity: take,
      unitPrice: tier.unitPrice,
      purchasePrice: tier.purchasePrice,
      batchNo: tier.batchNo,
      expiryDate: tier.expiryDate,
    });
    remaining -= take;
  }
  if (remaining > 0) {
    const first = tiers[0];
    allocations.push({
      quantity: remaining,
      unitPrice: first.unitPrice,
      purchasePrice: first.purchasePrice,
      batchNo: first.batchNo,
      expiryDate: first.expiryDate,
      shortfall: true,
    });
  }
  return allocations;
}

/** Blended line total for `quantity` across tiers, in taka (2dp). */
export function lineTotalForQty(tiers: PriceTier[], quantity: number): number {
  const cents = allocationsForQty(tiers, quantity).reduce(
    (sum, alloc) => sum + toCents(alloc.quantity * alloc.unitPrice),
    0,
  );
  return cents / 100;
}

/** Below-cost input for one cart line priced from its tiers. */
export function belowCostInputForTiers(
  id: string,
  tiers: PriceTier[],
  quantity: number,
): BelowCostLineInput {
  const allocations = allocationsForQty(tiers, quantity);
  const total = allocations.reduce(
    (sum, alloc) => sum + alloc.quantity * alloc.unitPrice,
    0,
  );
  return {
    id,
    quantity,
    unitPrice: quantity > 0 ? total / quantity : 0,
    purchasePrice: tiers[0]?.purchasePrice ?? null,
    allocations,
  };
}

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
  const lineCents = lines.map((line) =>
    line.allocations && line.allocations.length > 0
      ? line.allocations.reduce(
          (sum, alloc) => sum + toCents(alloc.quantity * alloc.unitPrice),
          0,
        )
      : toCents(line.quantity * line.unitPrice),
  );
  const subtotalCents = lineCents.reduce((sum, cents) => sum + cents, 0);
  // The RPC refuses a discount above the subtotal, but clamp anyway
  // so a stale or offline figure can never flip the sign.
  const discountCents = Math.max(
    0,
    Math.min(toCents(discount), subtotalCents),
  );
  const flagged: BelowCostLine[] = [];
  lines.forEach((line, index) => {
    const cents = lineCents[index];
    const shareCents =
      subtotalCents > 0
        ? Math.round((discountCents * cents) / subtotalCents)
        : 0;
    const effectiveCents = cents - shareCents;
    if (line.allocations && line.allocations.length > 0) {
      // Per-tier (Area C2): only allocations with a known cost are
      // judged. The kept money is shared across allocations in
      // proportion to their subtotals, like the discount itself.
      // Each tier judged on its own: a profitable first batch
      // must not hide a second batch sold below its cost.
      let knownCostCents = 0;
      let knownQty = 0;
      let lossCents = 0;
      for (const alloc of line.allocations) {
        if (alloc.purchasePrice === null || !(alloc.purchasePrice > 0)) {
          continue;
        }
        const allocCents = toCents(alloc.quantity * alloc.unitPrice);
        const keptCents =
          cents > 0
            ? Math.round((effectiveCents * allocCents) / cents)
            : 0;
        const costCents = toCents(alloc.purchasePrice * alloc.quantity);
        knownCostCents += costCents;
        knownQty += alloc.quantity;
        if (keptCents < costCents) lossCents += costCents - keptCents;
      }
      if (knownQty === 0 || lossCents === 0) return;
      flagged.push({
        ...line,
        // Weighted known cost, for the "{cost}" display slot.
        purchasePrice: knownCostCents / knownQty / 100,
        effectiveUnitPrice:
          line.quantity > 0 ? effectiveCents / line.quantity / 100 : 0,
        loss: lossCents / 100,
      });
      return;
    }
    const purchasePrice = line.purchasePrice;
    if (purchasePrice === null || !(purchasePrice > 0)) return;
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
