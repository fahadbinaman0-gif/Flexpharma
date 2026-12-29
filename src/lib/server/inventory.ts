import { createClient } from "@/lib/supabase/server";
import { requireMembership } from "@/lib/server/membership";
import {
  fetchAllPages,
  fetchAllPagesInChunks,
  looseTable,
} from "@/lib/server/fetch-all-pages";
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
  const term = search?.trim().replace(/[,%().]/g, "");
  // Paged (Area C4): brand order + id tiebreak, errors propagate
  // instead of silently truncating at the PostgREST 1000-row cap.
  const rows = await fetchAllPages<MedicineRow>((from, to) => {
    let query = supabase
      .from("medicines")
      .select("*")
      .eq("organization_id", organization.id)
      .eq("is_active", true)
      .order("brand_name", { ascending: true })
      .order("id", { ascending: true });
    if (term) {
      query = query.or(
        `brand_name.ilike.%${term}%,generic_name.ilike.%${term}%,barcode.ilike.%${term}%`,
      );
    }
    return query.range(from, to) as PromiseLike<{
      data: MedicineRow[] | null;
      error: { message?: string; code?: string } | null;
    }>;
  });
  return rows;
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
  return fetchAllPages<BranchRow>(
    (from, to) =>
      supabase
        .from("branches")
        .select("*")
        .eq("organization_id", organization.id)
        .order("is_default", { ascending: false })
        .order("name", { ascending: true })
        .order("id", { ascending: true })
        .range(from, to) as PromiseLike<{
        data: BranchRow[] | null;
        error: { message?: string; code?: string } | null;
      }>,
  );
}

export type BatchWithMedicine = InventoryBatchRow & {
  medicines: Pick<
    MedicineRow,
    "brand_name" | "generic_name" | "strength" | "dosage_form" | "min_stock" | "pack_size"
  >;
};

type BatchRowLoose = InventoryBatchRow & {
  purchase_price: number | null;
};

/** Attach the medicine summary the old embedded join provided. */
async function attachMedicines(
  organizationId: string,
  batches: BatchRowLoose[],
): Promise<BatchWithMedicine[]> {
  if (batches.length === 0) return [];
  const supabase = await createClient();
  const medicineIds = [...new Set(batches.map((b) => b.medicine_id))];
  type MedSummary = BatchWithMedicine["medicines"] & { id: string };
  const medicines = await fetchAllPagesInChunks<MedSummary, string>(
    medicineIds,
    (chunk, from, to) =>
      supabase
        .from("medicines")
        .select(
          "id, brand_name, generic_name, strength, dosage_form, min_stock, pack_size",
        )
        .eq("organization_id", organizationId)
        .in("id", chunk)
        .order("id", { ascending: true })
        .range(from, to) as PromiseLike<{
        data: MedSummary[] | null;
        error: { message?: string; code?: string } | null;
      }>,
  );
  const byId = new Map(medicines.map((m) => [m.id, m]));
  return batches.map((batch) => ({
    ...batch,
    // Masked view: cost is null for non-owners. Keep the row
    // shape; consumers treat 0/null cost as unknown.
    purchase_price: batch.purchase_price ?? 0,
    medicines: byId.get(batch.medicine_id) ?? {
      brand_name: "",
      generic_name: null,
      strength: null,
      dosage_form: null,
      min_stock: 0,
      pack_size: null,
    },
  })) as BatchWithMedicine[];
}

function isMissingRelation(error: unknown): boolean {
  const code = (error as { code?: string }).code;
  const message = error instanceof Error ? error.message : "";
  return (
    code === "42P01" ||
    code === "PGRST205" ||
    message.includes("inventory_batches_masked")
  );
}

export async function listBatches(
  branchId?: string,
): Promise<BatchWithMedicine[]> {
  const { organization } = await requireMembership();
  const supabase = await createClient();
  // Removed batches (migration 0053) never list again — POS,
  // inventory, medicine page and the edit dialog all read here.
  // Paged with FEFO order + id tiebreak (Area C1/C4): expiry,
  // then batch created_at, then id — the create_sale RPC order.
  // branchId scopes to one branch (the POS counter); omitted
  // means every branch (inventory/restock reads).
  // Cost (migration 0055): purchase_price is column-revoked on
  // the table; the masked view returns it to the owner only.
  // Before 0055 the view is missing — fall back to the table
  // (and before 0053, without the removed_at filter).
  const load = (source: string, withRemovedFilter: boolean) =>
    fetchAllPages<BatchRowLoose>((from, to) => {
      let query = looseTable(supabase, source)
        .select("*")
        .eq("organization_id", organization.id);
      if (branchId) query = query.eq("branch_id", branchId);
      if (withRemovedFilter) query = query.is("removed_at", null);
      return query
        .order("expiry_date", { ascending: true })
        .order("created_at", { ascending: true })
        .order("id", { ascending: true })
        .range(from, to) as unknown as PromiseLike<{
        data: BatchRowLoose[] | null;
        error: { message?: string; code?: string } | null;
      }>;
    });
  try {
    return await attachMedicines(
      organization.id,
      await load("inventory_batches_masked", true),
    );
  } catch (error) {
    if (!isMissingRelation(error)) throw error;
  }
  try {
    return await attachMedicines(
      organization.id,
      await load("inventory_batches", true),
    );
  } catch (error) {
    const code = (error as { code?: string }).code;
    const message = error instanceof Error ? error.message : "";
    if (code === "42703" || message.includes("removed_at")) {
      return attachMedicines(
        organization.id,
        await load("inventory_batches", false),
      );
    }
    throw error;
  }
}

export async function getBatch(
  batchId: string,
): Promise<BatchWithMedicine | null> {
  const { organization } = await requireMembership();
  const supabase = await createClient();
  for (const source of ["inventory_batches_masked", "inventory_batches"]) {
    const { data, error } = await looseTable(supabase, source)
      .select("*")
      .eq("id", batchId)
      .eq("organization_id", organization.id)
      .single();
    if (!error && data) {
      const [batch] = await attachMedicines(organization.id, [
        data as unknown as BatchRowLoose,
      ]);
      return batch ?? null;
    }
    if (error && !isMissingRelation(error)) return null;
  }
  return null;
}

export async function listMovementsForBatch(
  batchId: string,
): Promise<StockMovementRow[]> {
  const { organization } = await requireMembership();
  const supabase = await createClient();
  return fetchAllPages<StockMovementRow>(
    (from, to) =>
      supabase
        .from("stock_movements")
        .select("*")
        .eq("batch_id", batchId)
        .eq("organization_id", organization.id)
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .range(from, to) as PromiseLike<{
        data: StockMovementRow[] | null;
        error: { message?: string; code?: string } | null;
      }>,
  );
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
