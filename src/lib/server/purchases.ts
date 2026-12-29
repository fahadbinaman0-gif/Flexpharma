import { createClient } from "@/lib/supabase/server";
import { requireMembership } from "@/lib/server/membership";
import type {
  PaymentRow,
  PurchaseItemMaskedRow,
  PurchaseRow,
  SupplierRow,
} from "@/lib/supabase/database.types";

/**
 * Phase 4 read helpers (server only). Every query is scoped to the
 * user's own organization, resolved from their authenticated
 * membership — the browser never supplies an organization_id.
 * RLS enforces the same scope in the database.
 */

export async function listSuppliers(): Promise<SupplierRow[]> {
  const { organization } = await requireMembership();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("suppliers")
    .select("*")
    .eq("organization_id", organization.id)
    .eq("is_active", true)
    .order("name", { ascending: true });
  if (error || !data) return [];
  return data as SupplierRow[];
}

export async function getSupplier(
  supplierId: string,
): Promise<SupplierRow | null> {
  const { organization } = await requireMembership();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("suppliers")
    .select("*")
    .eq("id", supplierId)
    .eq("organization_id", organization.id)
    .single();
  if (error || !data) return null;
  return data as SupplierRow;
}

export async function getSupplierBalances(): Promise<
  Record<string, number>
> {
  const { organization } = await requireMembership();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("supplier_balances", {
    p_organization_id: organization.id,
  });
  if (error || !data) return {};
  const balances: Record<string, number> = {};
  for (const row of data) {
    balances[row.supplier_id] = row.outstanding;
  }
  return balances;
}

export type PurchaseWithSupplier = PurchaseRow & {
  suppliers: Pick<SupplierRow, "name">;
};

export async function listPurchases(): Promise<PurchaseWithSupplier[]> {
  const { organization } = await requireMembership();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("purchases")
    .select("*, suppliers(name)")
    .eq("organization_id", organization.id)
    .order("created_at", { ascending: false });
  if (error || !data) return [];
  return data as unknown as PurchaseWithSupplier[];
}

export async function getPurchase(
  purchaseId: string,
): Promise<PurchaseWithSupplier | null> {
  const { organization } = await requireMembership();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("purchases")
    .select("*, suppliers(name)")
    .eq("id", purchaseId)
    .eq("organization_id", organization.id)
    .single();
  if (error || !data) return null;
  return data as unknown as PurchaseWithSupplier;
}

/**
 * Purchase lines through the masked view (migration 0055):
 * purchase_price is null unless the caller is the Owner, so cost
 * never reaches a manager/staff payload.
 */
export async function listPurchaseItems(
  purchaseId: string,
): Promise<PurchaseItemMaskedRow[]> {
  const { organization } = await requireMembership();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("purchase_items_masked")
    .select("*")
    .eq("purchase_id", purchaseId)
    .eq("organization_id", organization.id)
    .order("created_at", { ascending: true });
  if (error || !data) return [];
  return data as PurchaseItemMaskedRow[];
}

export async function listPurchasePayments(
  purchaseId: string,
): Promise<PaymentRow[]> {
  const { organization } = await requireMembership();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("payments")
    .select("*")
    .eq("reference_type", "purchase")
    .eq("reference_id", purchaseId)
    .eq("organization_id", organization.id)
    .order("created_at", { ascending: false });
  if (error || !data) return [];
  return data as PaymentRow[];
}

export async function listPurchasesForSupplier(
  supplierId: string,
): Promise<PurchaseWithSupplier[]> {
  const { organization } = await requireMembership();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("purchases")
    .select("*, suppliers(name)")
    .eq("supplier_id", supplierId)
    .eq("organization_id", organization.id)
    .order("created_at", { ascending: false });
  if (error || !data) return [];
  return data as unknown as PurchaseWithSupplier[];
}
