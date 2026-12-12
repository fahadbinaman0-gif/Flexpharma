import { lineTotal } from "@/lib/validation/purchases";
import type { MedicineRow } from "@/lib/supabase/database.types";

/** The batch fields the planner reads (BatchWithMedicine satisfies this). */
export interface RestockBatchInput {
  medicine_id: string;
  expiry_date: string;
  quantity_on_hand: number;
  purchase_price: number;
  selling_price: number;
  created_at: string;
}

/**
 * Restock planner — pure math (no database, no session), so every
 * rule is unit-testable without a live Supabase project.
 *
 * Rules (stated in the UI too, so the owner can see how each number
 * was reached — nothing is invented):
 * - A medicine is "low stock" when its sellable on-hand (unexpired
 *   batches only — expired stock can never be sold) is at or below
 *   its own minimum stock (default 10). Only medicines the pharmacy
 *   has stocked before (at least one batch) are listed.
 * - Sell rate: units sold per day over the last HISTORY_DAYS days,
 *   from real sales history (completed sales, returns subtracted).
 * - When a medicine sold in the last 30 days: suggest enough to
 *   cover COVER_DAYS days of sales, minus what is on hand, never
 *   below zero. Basis: "sales".
 * - When it sold nothing in the last 30 days: there is no rate to
 *   trust, so suggest enough to reach twice the minimum stock, minus
 *   what is on hand, never below zero. Basis: "no-history".
 * - Estimated cost uses the pharmacy's own latest batch purchase
 *   price; when that batch price is 0 (or there is no usable batch
 *   price) the shared catalog reference price is used instead; when
 *   neither exists the price is 0 and the line shows "no price yet".
 */

export const HISTORY_DAYS = 30;
export const COVER_DAYS = 14;
export const FALLBACK_TARGET_MULTIPLIER = 2;

export type RestockBasis = "sales" | "no-history";
export type RestockPriceSource = "batch" | "catalog" | "none";

export interface RestockPlanItem {
  medicineId: string;
  brandName: string;
  genericName: string | null;
  strength: string | null;
  dosageForm: string | null;
  onHand: number;
  minStock: number;
  /** Units sold in the last HISTORY_DAYS days (returns subtracted). */
  unitsSold: number;
  /** Units sold per day over the last HISTORY_DAYS days. */
  dailyRate: number;
  suggestedQty: number;
  basis: RestockBasis;
  /** Estimated unit purchase price (৳). */
  purchasePrice: number;
  priceSource: RestockPriceSource;
  /** Selling price to pre-fill on the purchase form (৳). */
  sellingPrice: number;
  /** Supplier of the most recent purchase of this medicine, if any. */
  lastSupplierId: string | null;
}

export interface RestockSupplierGroup {
  supplierId: string | null;
  supplierName: string | null;
  items: RestockPlanItem[];
}

/** Units sold per day over the last HISTORY_DAYS days. */
export function computeDailySellRate(unitsSold: number): number {
  return unitsSold / HISTORY_DAYS;
}

export interface SuggestQuantityInput {
  onHand: number;
  minStock: number;
  unitsSold: number;
}

/**
 * Suggested order quantity for one medicine, plus which rule produced
 * it. Never below zero: an item already holding 14 days of cover (or
 * twice its minimum) suggests 0 and the owner can raise it by hand.
 */
export function suggestRestockQuantity(input: SuggestQuantityInput): {
  suggestedQty: number;
  dailyRate: number;
  basis: RestockBasis;
} {
  const { onHand, minStock, unitsSold } = input;
  const dailyRate = computeDailySellRate(unitsSold);
  if (unitsSold > 0) {
    const coverQty = Math.ceil(dailyRate * COVER_DAYS);
    return {
      suggestedQty: Math.max(0, coverQty - onHand),
      dailyRate,
      basis: "sales",
    };
  }
  const target = minStock * FALLBACK_TARGET_MULTIPLIER;
  return {
    suggestedQty: Math.max(0, target - onHand),
    dailyRate,
    basis: "no-history",
  };
}

/** Estimated cost of one draft line (display only — the purchase RPC computes the real total). */
export function restockLineCost(quantity: number, unitPrice: number): number {
  return lineTotal(quantity, unitPrice);
}

/** Estimated cost of a whole supplier draft at the chosen quantities. */
export function restockDraftCost(
  lines: { quantity: number; purchasePrice: number }[],
): number {
  return lines.reduce(
    (sum, line) => sum + restockLineCost(line.quantity, line.purchasePrice),
    0,
  );
}

/**
 * Strip the estimated unit cost out of a restock plan (Feature 8).
 * Pure, so the rule is unit-testable: quantities, stock levels,
 * sell rates and suggested quantities all survive — only the
 * purchase price becomes 0, the plan's own "no price yet" value,
 * and the price source becomes "none". The planner hides every
 * cost-derived cell for a role without cost.view, so the 0 is
 * never rendered as a real cost; the purchase form it opens then
 * asks for the price from the supplier invoice instead.
 */
export function stripCostFromRestockPlan(
  groups: RestockSupplierGroup[],
): RestockSupplierGroup[] {
  return groups.map((group) => ({
    ...group,
    items: group.items.map((item) => ({
      ...item,
      purchasePrice: 0,
      priceSource: "none" as const,
    })),
  }));
}

export interface RestockInputs {
  medicines: MedicineRow[];
  batches: RestockBatchInput[];
  /** Units sold in the last HISTORY_DAYS days, by medicine id. */
  unitsSoldByMedicine: Map<string, number>;
  /** Supplier of the most recent purchase, by medicine id. */
  lastSupplierByMedicine: Map<string, string>;
  /** Shared catalog reference price (retail), by medicine id. */
  catalogPriceByMedicine: Map<string, number>;
  /** Today's date as YYYY-MM-DD (Dhaka) — batches expiring before it are dead stock. */
  today: string;
}

function latestBatchPrice(
  batches: RestockBatchInput[],
): { purchasePrice: number; sellingPrice: number } | null {
  if (batches.length === 0) return null;
  const latest = [...batches].sort((a, b) =>
    a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : 0,
  )[0];
  return {
    purchasePrice: Number(latest.purchase_price),
    sellingPrice: Number(latest.selling_price),
  };
}

/**
 * Low-stock medicines with a suggested order quantity each. Sellable
 * on-hand counts unexpired batches only; a medicine whose batches are
 * all expired (or all empty) is out of stock. Medicines never stocked
 * have no batch, no supplier and no sales history, so they are left
 * out — the owner adds those through the normal purchase form.
 */
export function buildRestockItems(inputs: RestockInputs): RestockPlanItem[] {
  const batchesByMedicine = new Map<string, RestockBatchInput[]>();
  for (const batch of inputs.batches) {
    const list = batchesByMedicine.get(batch.medicine_id) ?? [];
    list.push(batch);
    batchesByMedicine.set(batch.medicine_id, list);
  }

  const items: RestockPlanItem[] = [];
  for (const medicine of inputs.medicines) {
    const batches = batchesByMedicine.get(medicine.id);
    if (!batches || batches.length === 0) continue;
    const onHand = batches.reduce(
      (sum, batch) =>
        batch.expiry_date < inputs.today
          ? sum
          : sum + batch.quantity_on_hand,
      0,
    );
    const minStock = medicine.min_stock ?? 10;
    if (onHand > minStock) continue;
    const unitsSold = inputs.unitsSoldByMedicine.get(medicine.id) ?? 0;
    const { suggestedQty, dailyRate, basis } = suggestRestockQuantity({
      onHand,
      minStock,
      unitsSold,
    });
    const latest = latestBatchPrice(batches);
    const catalogPrice = inputs.catalogPriceByMedicine.get(medicine.id);
    const purchasePrice =
      latest !== null && latest.purchasePrice > 0
        ? latest.purchasePrice
        : catalogPrice !== undefined && catalogPrice > 0
          ? catalogPrice
          : 0;
    const priceSource: RestockPriceSource =
      latest !== null && latest.purchasePrice > 0
        ? "batch"
        : catalogPrice !== undefined && catalogPrice > 0
          ? "catalog"
          : "none";
    const sellingPrice =
      latest !== null && latest.sellingPrice > 0
        ? latest.sellingPrice
        : catalogPrice !== undefined && catalogPrice > 0
          ? catalogPrice
          : 0;
    items.push({
      medicineId: medicine.id,
      brandName: medicine.brand_name,
      genericName: medicine.generic_name,
      strength: medicine.strength,
      dosageForm: medicine.dosage_form,
      onHand,
      minStock,
      unitsSold,
      dailyRate,
      suggestedQty,
      basis,
      purchasePrice,
      priceSource,
      sellingPrice,
      lastSupplierId:
        inputs.lastSupplierByMedicine.get(medicine.id) ?? null,
    });
  }
  // Most urgent first: out of stock, then lowest on-hand, then name.
  items.sort(
    (a, b) =>
      a.onHand - b.onHand || a.brandName.localeCompare(b.brandName),
  );
  return items;
}

/**
 * Group plan items by the supplier who last supplied them, so the
 * owner sees what to order from whom. Medicines never bought from a
 * recorded supplier land in the unassigned group (last) — the owner
 * picks a supplier when creating that purchase. Named groups sort by
 * supplier name.
 */
export function groupRestockItems(
  items: RestockPlanItem[],
  supplierNames: Map<string, string>,
): RestockSupplierGroup[] {
  const bySupplier = new Map<string, RestockPlanItem[]>();
  const unassigned: RestockPlanItem[] = [];
  for (const item of items) {
    if (item.lastSupplierId) {
      const list = bySupplier.get(item.lastSupplierId) ?? [];
      list.push(item);
      bySupplier.set(item.lastSupplierId, list);
    } else {
      unassigned.push(item);
    }
  }
  const groups: RestockSupplierGroup[] = [...bySupplier.entries()]
    .map(([supplierId, groupItems]) => ({
      supplierId,
      supplierName: supplierNames.get(supplierId) ?? null,
      items: groupItems,
    }))
    .sort((a, b) =>
      (a.supplierName ?? "").localeCompare(b.supplierName ?? ""),
    );
  if (unassigned.length > 0) {
    groups.push({
      supplierId: null,
      supplierName: null,
      items: unassigned,
    });
  }
  return groups;
}
