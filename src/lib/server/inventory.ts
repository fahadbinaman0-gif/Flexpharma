import { createClient } from "@/lib/supabase/server";
import { requireMembership } from "@/lib/server/membership";
import type {
  BranchRow,
  InventoryBatchRow,
  MedicineRow,
  StockMovementRow,
} from "@/lib/supabase/database.types";

/**
 * Phase 3 read helpers (server only). Every query is scoped to the
 * user's own organization, resolved from their authenticated
 * membership — the browser never supplies an organization_id.
 * RLS enforces the same scope in the database.
 */

export async function listMedicines(search?: string): Promise<MedicineRow[]> {
  const { organization } = await requireMembership();
  const supabase = await createClient();
  let query = supabase
    .from("medicines")
    .select("*")
    .eq("organization_id", organization.id)
    .eq("is_active", true)
    .order("brand_name", { ascending: true });
  const term = search?.trim().replace(/[,%().]/g, "");
  if (term) {
    query = query.or(
      `brand_name.ilike.%${term}%,generic_name.ilike.%${term}%,barcode.ilike.%${term}%`,
    );
  }
  const { data, error } = await query;
  if (error || !data) return [];
  return data as MedicineRow[];
}

export async function getMedicine(
  medicineId: string,
): Promise<MedicineRow | null> {
  const { organization } = await requireMembership();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("medicines")
    .select("*")
    .eq("id", medicineId)
    .eq("organization_id", organization.id)
    .single();
  if (error || !data) return null;
  return data as MedicineRow;
}

export async function listBranches(): Promise<BranchRow[]> {
  const { organization } = await requireMembership();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("branches")
    .select("*")
    .eq("organization_id", organization.id)
    .order("is_default", { ascending: false })
    .order("name", { ascending: true });
  if (error || !data) return [];
  return data as BranchRow[];
}

export type BatchWithMedicine = InventoryBatchRow & {
  medicines: Pick<
    MedicineRow,
    "brand_name" | "generic_name" | "strength" | "dosage_form" | "min_stock" | "pack_size"
  >;
};

export async function listBatches(): Promise<BatchWithMedicine[]> {
  const { organization } = await requireMembership();
  const supabase = await createClient();
  // Removed batches (migration 0053) never list again — POS,
  // inventory, medicine page and the edit dialog all read here.
  // Before 0053 applies the column is missing and the filter
  // errors; fall back to the unfiltered list (a removed batch's
  // stock is already 0, so it cannot sell either way).
  const filtered = await supabase
    .from("inventory_batches")
    .select("*, medicines(brand_name, generic_name, strength, dosage_form, min_stock, pack_size)")
    .eq("organization_id", organization.id)
    .is("removed_at", null)
    .order("expiry_date", { ascending: true });
  const { data, error } = filtered.error
    ? await supabase
        .from("inventory_batches")
        .select("*, medicines(brand_name, generic_name, strength, dosage_form, min_stock, pack_size)")
        .eq("organization_id", organization.id)
        .order("expiry_date", { ascending: true })
    : filtered;
  if (error || !data) return [];
  // The joined `medicines(...)` select can carry a query-error branch;
  // RLS + the org filter above already guarantee the shape.
  return data as unknown as BatchWithMedicine[];
}

export async function getBatch(
  batchId: string,
): Promise<BatchWithMedicine | null> {
  const { organization } = await requireMembership();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("inventory_batches")
    .select("*, medicines(brand_name, generic_name, strength, dosage_form, min_stock, pack_size)")
    .eq("id", batchId)
    .eq("organization_id", organization.id)
    .single();
  if (error || !data) return null;
  return data as unknown as BatchWithMedicine;
}

export async function listMovementsForBatch(
  batchId: string,
): Promise<StockMovementRow[]> {
  const { organization } = await requireMembership();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("stock_movements")
    .select("*")
    .eq("batch_id", batchId)
    .eq("organization_id", organization.id)
    .order("created_at", { ascending: false });
  if (error || !data) return [];
  return data as StockMovementRow[];
}

export async function countDemoMedicines(): Promise<number> {
  const { organization } = await requireMembership();
  const supabase = await createClient();
  const { count } = await supabase
    .from("medicines")
    .select("id", { count: "exact", head: true })
    .eq("organization_id", organization.id)
    .eq("data_source", "demo");
  return count ?? 0;
}
