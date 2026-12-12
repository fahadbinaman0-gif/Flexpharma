/**
 * Stock take (shelf counting) — pure logic, no database, no React.
 *
 * A stock take is a session of per-batch counts. Each line carries
 * the system quantity SNAPSHOT taken when the batch was added to
 * the count and the quantity the shopkeeper actually counted on
 * the shelf (null until counted). Applying posts, per batch, an
 * adjustment of (counted - snapshot) through the existing
 * adjust_stock RPC with reason 'count_correction'.
 *
 * Why snapshot-delta, not counted-as-truth: counting takes time,
 * and the shop keeps selling meanwhile. If the system said 100,
 * the shelf held 90 (10 short), and then 5 were sold (system 95,
 * shelf 85), posting -10 lands the system on 85 — the truth.
 * Forcing the system to the counted 90 would resurrect the 5 sold
 * units. Recorded movements during counting are legitimate and
 * are never undone by a count.
 *
 * The one case snapshot-delta cannot post is when the batch's
 * current quantity + delta would go below zero (more was sold
 * during counting than the shelf count allows for). Those batches
 * are SKIPPED and reported for a recount — the movement trigger
 * would refuse the adjustment anyway, and inventing a smaller
 * correction would falsify the record.
 */

export type StockTakeStatus = "draft" | "completed";

export type StockTakeAction = "count" | "apply" | "discard";

/**
 * Session state machine. A draft can be counted in, applied, or
 * discarded (deleted). A completed session is a read-only record:
 * nothing may change it, and applying twice is impossible — the
 * server also claims the draft -> completed transition with a
 * conditional UPDATE so a double tap cannot double-apply.
 */
export function canStockTakeAction(
  status: StockTakeStatus,
  action: StockTakeAction,
): boolean {
  void action;
  return status === "draft";
}

/**
 * Who may APPLY a stock take. Counting follows the Owner's
 * Inventory module switch, but applying posts through
 * adjust_stock(), which the database restricts to Owner/Manager —
 * so Staff who are switched ON can count, and an Owner or Manager
 * applies. Mirrors the RPC; the RPC is still the authority.
 */
export function canApplyStockTake(
  role: "owner" | "manager" | "staff" | null | undefined,
): boolean {
  return role === "owner" || role === "manager";
}

export interface StockTakeLine {
  itemId: string;
  batchId: string | null;
  medicineId: string | null;
  /** Snapshot of quantity_on_hand when the batch joined the count. */
  systemQty: number;
  /** What was counted on the shelf; null = not counted yet. */
  countedQty: number | null;
  /**
   * Per-unit purchase price, for the variance value. Only ever
   * populated server-side for users with cost.view; null otherwise,
   * and the summary then carries no money figure at all.
   */
  purchasePrice: number | null;
}

/** counted - system for one line; null until the batch is counted. */
export function lineVariance(line: StockTakeLine): number | null {
  if (line.countedQty === null) return null;
  return line.countedQty - line.systemQty;
}

export interface StockTakeSummary {
  /** Distinct medicines with at least one counted batch. */
  medicinesCounted: number;
  batchesTotal: number;
  batchesCounted: number;
  batchesWithVariance: number;
  /** Total units the shelf was short (positive number). */
  unitsShort: number;
  /** Total units the shelf had extra (positive number). */
  unitsOver: number;
  /**
   * Signed variance value at purchase cost (negative = stock
   * missing), in taka. Null unless every counted line carried a
   * purchase price — i.e. the viewer has cost.view. Never a
   * partial figure.
   */
  varianceValue: number | null;
}

export function summarizeStockTake(
  lines: StockTakeLine[],
): StockTakeSummary {
  const counted = lines.filter((line) => line.countedQty !== null);
  const medicines = new Set(
    counted
      .map((line) => line.medicineId)
      .filter((id): id is string => id !== null),
  );
  let batchesWithVariance = 0;
  let unitsShort = 0;
  let unitsOver = 0;
  // Money in integer paisa: purchase prices are NUMERIC in the DB
  // and arrive as JS numbers; rounding each unit price to paisa
  // first keeps the total exact to the paisa.
  let variancePaisa = 0;
  let allPriced = counted.length > 0;
  for (const line of counted) {
    const variance = lineVariance(line) ?? 0;
    if (variance !== 0) batchesWithVariance += 1;
    if (variance < 0) unitsShort += -variance;
    if (variance > 0) unitsOver += variance;
    if (line.purchasePrice === null) {
      allPriced = false;
    } else {
      variancePaisa += Math.round(line.purchasePrice * 100) * variance;
    }
  }
  return {
    medicinesCounted: medicines.size,
    batchesTotal: lines.length,
    batchesCounted: counted.length,
    batchesWithVariance,
    unitsShort,
    unitsOver,
    varianceValue: allPriced ? variancePaisa / 100 : null,
  };
}

export type ApplyDecision =
  | {
      kind: "adjust";
      itemId: string;
      batchId: string;
      /** Signed delta to post (counted - snapshot); never zero. */
      delta: number;
      type: "ADJUSTMENT_IN" | "ADJUSTMENT_OUT";
      quantity: number;
      /** System quantity moved since the snapshot (sold meanwhile). */
      changedSinceCount: boolean;
    }
  | {
      kind: "skip";
      itemId: string;
      batchId: string | null;
      reason: "not-counted" | "no-variance" | "batch-missing" | "would-go-negative";
      changedSinceCount: boolean;
    };

/**
 * Decide what applying posts for every line, given each batch's
 * CURRENT quantity_on_hand. Pure: the server action loads current
 * quantities, runs this, then posts the "adjust" decisions through
 * adjust_stock one by one and reports the skips honestly.
 */
export function planStockTakeApply(
  lines: StockTakeLine[],
  currentQtyByBatch: ReadonlyMap<string, number>,
): ApplyDecision[] {
  return lines.map((line) => {
    const current =
      line.batchId === null
        ? undefined
        : currentQtyByBatch.get(line.batchId);
    const changedSinceCount =
      current !== undefined && current !== line.systemQty;
    if (line.countedQty === null) {
      return {
        kind: "skip",
        itemId: line.itemId,
        batchId: line.batchId,
        reason: "not-counted",
        changedSinceCount,
      };
    }
    const delta = line.countedQty - line.systemQty;
    if (delta === 0) {
      return {
        kind: "skip",
        itemId: line.itemId,
        batchId: line.batchId,
        reason: "no-variance",
        changedSinceCount,
      };
    }
    if (line.batchId === null || current === undefined) {
      return {
        kind: "skip",
        itemId: line.itemId,
        batchId: line.batchId,
        reason: "batch-missing",
        changedSinceCount,
      };
    }
    if (current + delta < 0) {
      return {
        kind: "skip",
        itemId: line.itemId,
        batchId: line.batchId,
        reason: "would-go-negative",
        changedSinceCount,
      };
    }
    return {
      kind: "adjust",
      itemId: line.itemId,
      batchId: line.batchId,
      delta,
      type: delta > 0 ? "ADJUSTMENT_IN" : "ADJUSTMENT_OUT",
      quantity: Math.abs(delta),
      changedSinceCount,
    };
  });
}

/** One medicine found by the counting-screen search, with its batches. */
export interface StockTakeSearchMedicine {
  medicineId: string;
  label: string;
  genericName: string | null;
  batches: {
    batchId: string;
    batchNo: string;
    expiryDate: string;
    quantityOnHand: number;
    /** Already in this stock take — shown as added, not re-added. */
    alreadyAdded: boolean;
  }[];
}

/** Medicine display label snapshot, e.g. "Napa 500 mg · Tablet". */
export function stockTakeMedicineLabel(medicine: {
  brand_name: string;
  strength: string | null;
  dosage_form: string | null;
}): string {
  const parts = [medicine.brand_name];
  if (medicine.strength) parts.push(medicine.strength);
  const head = parts.join(" ");
  return medicine.dosage_form ? `${head} · ${medicine.dosage_form}` : head;
}
