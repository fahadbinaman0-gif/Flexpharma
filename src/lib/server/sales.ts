import { createClient } from "@/lib/supabase/server";
import { requireMembership } from "@/lib/server/membership";
import { todayDhakaISO } from "@/lib/dates";
import { findBelowCostLines } from "@/lib/below-cost";
import { recentSoldMedicineIds } from "@/lib/pos-list";
import {
  listBatches,
  listMedicines,
  type BatchWithMedicine,
} from "@/lib/server/inventory";
import type {
  MedicineRow,
  PaymentRow,
  SaleItemRow,
  SaleRow,
} from "@/lib/supabase/database.types";

/** The FEFO batch behind a sellable medicine's displayed price. */
export type FefoBatchInfo = {
  batchNo: string;
  expiryDate: string;
  qty: number;
  /**
   * What the pharmacy paid per unit for this batch. Null means no
   * purchase price was recorded (the database default) — the POS
   * never warns on an unknown cost — OR the price was stripped for
   * a role without cost.view (Feature 8): the client must treat
   * null as "unknown", never as 0, and never render it.
   */
  purchasePrice: number | null;
};

/** A medicine that can be sold right now, with its FEFO price. */
export type SellableMedicine = {
  medicine: MedicineRow;
  /** Total units across unexpired batches with stock. */
  availableQty: number;
  /** Selling price of the earliest-expiry batch with stock (FEFO). */
  unitPrice: number;
  /** The earliest-expiry unexpired batch with stock, or null. */
  fefoBatch: FefoBatchInfo | null;
};

/**
 * Pure sellable-stock summary: expired batches and empty batches never
 * count, and the first qualifying batch (batches arrive expiry-first)
 * sets the FEFO price and batch. Kept pure so the FEFO display rule is
 * unit-testable without a database.
 */
export function summarizeSellable(
  medicines: MedicineRow[],
  batches: BatchWithMedicine[],
  today: string,
): SellableMedicine[] {
  const byMedicine = new Map<string, SellableMedicine>();
  for (const medicine of medicines) {
    byMedicine.set(medicine.id, {
      medicine,
      availableQty: 0,
      unitPrice: 0,
      fefoBatch: null,
    });
  }
  // Batches arrive expiry-first (listBatches orders by expiry_date),
  // so the first unexpired batch with stock sets the FEFO price.
  for (const batch of batches) {
    if (batch.expiry_date < today) continue;
    if (batch.quantity_on_hand <= 0) continue;
    const entry = byMedicine.get(batch.medicine_id);
    if (!entry) continue;
    if (entry.availableQty === 0) {
      entry.unitPrice = Number(batch.selling_price);
      entry.fefoBatch = {
        batchNo: batch.batch_no,
        expiryDate: batch.expiry_date,
        qty: batch.quantity_on_hand,
        purchasePrice: Number(batch.purchase_price),
      };
    }
    entry.availableQty += batch.quantity_on_hand;
  }
  return [...byMedicine.values()].filter((entry) => entry.availableQty > 0);
}

/**
 * Strip the purchase price out of a sellable list (Feature 8).
 * Pure, so the rule is unit-testable: every FEFO batch keeps its
 * number, expiry, quantity and selling price — only the cost
 * becomes null, which the POS treats as "unknown cost" and never
 * renders. The server is the only place this runs: a payload built
 * from the stripped list can never leak a cost to the browser,
 * however the client is inspected.
 */
export function stripCostFromSellable(
  sellable: SellableMedicine[],
): SellableMedicine[] {
  return sellable.map((entry) =>
    entry.fefoBatch === null
      ? entry
      : {
          ...entry,
          fefoBatch: { ...entry.fefoBatch, purchasePrice: null },
        },
  );
}

/**
 * Medicines with sellable stock, cheapest by expiry first. The unit
 * price shown at the counter is the FEFO batch's selling price — the
 * database RPC re-derives it at the sale, so a changed price between
 * display and submit can never be charged.
 *
 * Cost is hidden by default: pass { includeCost: true } only when
 * the caller runs server-side (the below-cost check action) or the
 * signed-in role has cost.view (the POS page decides). Anything
 * else gets the stripped list, so no purchase price ever reaches a
 * staff or manager browser.
 */
export async function listSellableMedicines(
  options: { includeCost?: boolean } = {},
): Promise<SellableMedicine[]> {
  const [medicines, batches] = await Promise.all([
    listMedicines(),
    listBatches(),
  ]);
  const sellable = summarizeSellable(medicines, batches, todayDhakaISO());
  return options.includeCost === true ? sellable : stripCostFromSellable(sellable);
}

/**
 * Phase 5 read helpers (server only). Every query is scoped to the
 * user's own organization, resolved from their authenticated
 * membership — the browser never supplies an organization_id.
 * RLS enforces the same scope in the database.
 */

export type SaleItemWithMedicine = SaleItemRow & {
  medicines: Pick<
    MedicineRow,
    "brand_name" | "generic_name" | "strength" | "dosage_form"
  >;
};

export type SaleWithItems = SaleRow & {
  sale_items: SaleItemWithMedicine[];
};

export async function listSales(): Promise<SaleRow[]> {
  const { organization } = await requireMembership();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("sales")
    .select("*")
    .eq("organization_id", organization.id)
    .order("created_at", { ascending: false });
  if (error || !data) return [];
  return data as SaleRow[];
}

/**
 * Medicine ids from the pharmacy's most recent completed sales,
 * newest first, deduplicated — the POS default list leads with
 * the 3 most recently sold (owner, 2026-12-12). sale_items has no
 * organization column, so the join filters through its sale (the
 * restock planner's pattern). The newest 100 sale lines are more
 * than enough to name the recent medicines; a pharmacy that has
 * sold nothing gets an empty list and the POS falls back to its
 * existing order.
 */
export async function listRecentlySoldMedicineIds(): Promise<string[]> {
  const { organization } = await requireMembership();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("sale_items")
    .select(
      "medicine_id, quantity, quantity_returned, created_at, sales!inner(organization_id, status)",
    )
    .eq("sales.organization_id", organization.id)
    .eq("sales.status", "completed")
    .order("created_at", { ascending: false })
    .limit(100);
  if (error || !data) return [];
  return recentSoldMedicineIds(
    data as unknown as {
      medicine_id: string;
      quantity: number;
      quantity_returned: number;
      created_at: string;
    }[],
  );
}

export async function getSale(
  saleId: string,
): Promise<SaleWithItems | null> {
  const { organization } = await requireMembership();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("sales")
    .select(
      "*, sale_items(*, medicines(brand_name, generic_name, strength, dosage_form))",
    )
    .eq("id", saleId)
    .eq("organization_id", organization.id)
    .single();
  if (error || !data) return null;
  return data as unknown as SaleWithItems;
}

export async function listPaymentsForSale(
  saleId: string,
): Promise<PaymentRow[]> {
  const { organization } = await requireMembership();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("payments")
    .select("*")
    .eq("organization_id", organization.id)
    .eq("type", "sale")
    .eq("reference_id", saleId)
    .order("created_at", { ascending: true });
  if (error || !data) return [];
  return data as PaymentRow[];
}

/** Today's completed sales, for the POS screen and the dashboard. */
export async function listTodaySales(): Promise<SaleRow[]> {
  const { organization } = await requireMembership();
  const supabase = await createClient();
  const today = todayDhakaISO();
  const { data, error } = await supabase
    .from("sales")
    .select("*")
    .eq("organization_id", organization.id)
    .eq("status", "completed")
    .gte("created_at", `${today}T00:00:00+06:00`)
    .order("created_at", { ascending: false });
  if (error || !data) return [];
  return data as SaleRow[];
}

/**
 * Below-cost flag, computed at read time — no new column, no
 * migration. A sale's items already snapshot the batch each unit
 * came from (batch_id) and the price charged (unit_price), so the
 * flag is the recorded batch's purchase price against the price
 * actually kept after the sale discount's share. A returned sale
 * keeps its flag: it was still sold below cost.
 */

export type BelowCostSaleItem = {
  itemId: string;
  batchNo: string;
  purchasePrice: number;
  effectiveUnitPrice: number;
  loss: number;
};

/** Purchase prices for a set of batch ids in this pharmacy. */
async function purchasePricesByBatch(
  batchIds: string[],
): Promise<Map<string, number>> {
  const prices = new Map<string, number>();
  if (batchIds.length === 0) return prices;
  const { organization } = await requireMembership();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("inventory_batches")
    .select("id, purchase_price")
    .eq("organization_id", organization.id)
    .in("id", batchIds);
  if (error || !data) return prices;
  for (const row of data as { id: string; purchase_price: number }[]) {
    prices.set(row.id, Number(row.purchase_price));
  }
  return prices;
}

/** The below-cost lines of one loaded sale, with their loss. */
export async function getSaleBelowCostItems(
  sale: SaleWithItems,
): Promise<BelowCostSaleItem[]> {
  const prices = await purchasePricesByBatch(
    [...new Set(sale.sale_items.map((item) => item.batch_id))],
  );
  const flagged = findBelowCostLines(
    sale.sale_items.map((item) => ({
      id: item.id,
      quantity: item.quantity,
      unitPrice: Number(item.unit_price),
      purchasePrice: prices.get(item.batch_id) ?? null,
    })),
    Number(sale.discount),
  );
  const batchNoByItem = new Map(
    sale.sale_items.map((item) => [item.id, item.batch_no]),
  );
  return flagged.map((line) => ({
    itemId: line.id,
    batchNo: batchNoByItem.get(line.id) ?? "",
    purchasePrice: line.purchasePrice ?? 0,
    effectiveUnitPrice: line.effectiveUnitPrice,
    loss: line.loss,
  }));
}

/**
 * Which of the given sales has at least one below-cost line, in two
 * queries total (the items, then their batches' purchase prices) —
 * the sales list shows the flag without loading every sale's items
 * into the page. Returned sales are included: the flag describes
 * what was sold, not what still stands.
 */
export async function findBelowCostSaleIds(
  sales: SaleRow[],
): Promise<Set<string>> {
  const flagged = new Set<string>();
  if (sales.length === 0) return flagged;
  const saleById = new Map(sales.map((sale) => [sale.id, sale]));
  const supabase = await createClient();
  const { data: items, error: itemsError } = await supabase
    .from("sale_items")
    .select("sale_id, batch_id, quantity, unit_price")
    .in(
      "sale_id",
      sales.map((sale) => sale.id),
    );
  if (itemsError || !items) return flagged;
  const rows = items as Pick<
    SaleItemRow,
    "sale_id" | "batch_id" | "quantity" | "unit_price"
  >[];
  const prices = await purchasePricesByBatch([
    ...new Set(rows.map((row) => row.batch_id)),
  ]);
  const itemsBySale = new Map<string, typeof rows>();
  for (const row of rows) {
    const list = itemsBySale.get(row.sale_id) ?? [];
    list.push(row);
    itemsBySale.set(row.sale_id, list);
  }
  for (const [saleId, saleItems] of itemsBySale) {
    const sale = saleById.get(saleId);
    if (!sale) continue;
    const belowCost = findBelowCostLines(
      saleItems.map((item, index) => ({
        id: `${saleId}:${index}`,
        quantity: item.quantity,
        unitPrice: Number(item.unit_price),
        purchasePrice: prices.get(item.batch_id) ?? null,
      })),
      Number(sale.discount),
    );
    if (belowCost.length > 0) flagged.add(saleId);
  }
  return flagged;
}
