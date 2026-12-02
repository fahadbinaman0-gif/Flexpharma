import { createClient } from "@/lib/supabase/server";
import { requireMembership } from "@/lib/server/membership";
import { todayDhakaISO } from "@/lib/dates";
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
      };
    }
    entry.availableQty += batch.quantity_on_hand;
  }
  return [...byMedicine.values()].filter((entry) => entry.availableQty > 0);
}

/**
 * Medicines with sellable stock, cheapest by expiry first. The unit
 * price shown at the counter is the FEFO batch's selling price — the
 * database RPC re-derives it at the sale, so a changed price between
 * display and submit can never be charged.
 */
export async function listSellableMedicines(): Promise<SellableMedicine[]> {
  const [medicines, batches] = await Promise.all([
    listMedicines(),
    listBatches(),
  ]);
  return summarizeSellable(medicines, batches, todayDhakaISO());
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
