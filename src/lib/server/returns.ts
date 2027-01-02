import { createClient } from "@/lib/supabase/server";
import { requireMembership } from "@/lib/server/membership";
import {
  fetchAllPages,
  fetchAllPagesInChunks,
} from "@/lib/server/fetch-all-pages";
import type {
  MedicineRow,
  PurchaseReturnItemRow,
  PurchaseReturnRow,
  SaleReturnItemRow,
  SaleReturnRow,
} from "@/lib/supabase/database.types";

/**
 * Phase 14 read helpers (server only). Every query is scoped to the
 * user's own organization, resolved from their authenticated
 * membership — the browser never supplies an organization_id.
 * RLS enforces the same scope in the database.
 */

export type SaleReturnItemWithMedicine = SaleReturnItemRow & {
  medicines: Pick<
    MedicineRow,
    "brand_name" | "generic_name" | "strength" | "dosage_form"
  >;
};

export type SaleReturnWithItems = SaleReturnRow & {
  sale_return_items: SaleReturnItemWithMedicine[];
};

export type PurchaseReturnItemWithMedicine = PurchaseReturnItemRow & {
  medicines: Pick<
    MedicineRow,
    "brand_name" | "generic_name" | "strength" | "dosage_form"
  >;
};

export type PurchaseReturnWithItems = PurchaseReturnRow & {
  purchase_return_items: PurchaseReturnItemWithMedicine[];
};

export async function listSaleReturns(
  saleId: string,
): Promise<SaleReturnWithItems[]> {
  const { organization } = await requireMembership();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("sale_returns")
    .select(
      "*, sale_return_items(id, sale_return_id, sale_item_id, medicine_id, batch_id, quantity, unit_price, line_total, created_at, medicines(brand_name, generic_name, strength, dosage_form))",
    )
    .eq("sale_id", saleId)
    .eq("organization_id", organization.id)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false });
  if (error || !data) return [];
  return data as unknown as SaleReturnWithItems[];
}

export async function listPurchaseReturns(
  purchaseId: string,
): Promise<PurchaseReturnWithItems[]> {
  const { organization } = await requireMembership();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("purchase_returns")
    .select(
      "*, purchase_return_items(id, purchase_return_id, purchase_item_id, medicine_id, batch_id, batch_no, quantity, created_at, medicines(brand_name, generic_name, strength, dosage_form))",
    )
    .eq("purchase_id", purchaseId)
    .eq("organization_id", organization.id)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false });
  if (error || !data) return [];
  return data as unknown as PurchaseReturnWithItems[];
}

/** Total refunded for returns of the given sales (sale-date basis). */
export async function getReturnsTotalForSaleIds(
  saleIds: string[],
): Promise<number> {
  const bySaleId = await getReturnsTotalsBySaleId(saleIds);
  return [...bySaleId.values()].reduce((sum, amount) => sum + amount, 0);
}

/**
 * Refunded total per sale id (sale-date basis), for callers that
 * need each sale's own refund — the staff dashboard buckets the
 * last 7 days itself because the report RPC is owner/manager only.
 * Sales with no returns are absent from the map.
 */
export async function getReturnsTotalsBySaleId(
  saleIds: string[],
): Promise<Map<string, number>> {
  const totals = new Map<string, number>();
  if (saleIds.length === 0) return totals;
  const { organization } = await requireMembership();
  const supabase = await createClient();
  // Chunked .in() + paging (Area C4): totals must never lose
  // their tail to the 1000-row cap. Errors propagate.
  const data = await fetchAllPagesInChunks<
    { sale_id: string; refund_amount: number },
    string
  >([...new Set(saleIds)], (chunk, from, to) =>
    supabase
      .from("sale_returns")
      .select("id, sale_id, refund_amount")
      .in("sale_id", chunk)
      .eq("organization_id", organization.id)
      .order("id", { ascending: true })
      .range(from, to) as PromiseLike<{
      data: { sale_id: string; refund_amount: number }[] | null;
      error: { message?: string; code?: string } | null;
    }>,
  );
  for (const row of data) {
    totals.set(
      row.sale_id,
      (totals.get(row.sale_id) ?? 0) + Number(row.refund_amount),
    );
  }
  return totals;
}

/**
 * Refunded totals per purchase, for the purchases list: a purchase's
 * due is total − returned − paid. One query for the whole pharmacy —
 * no per-row lookup.
 */
export async function listPurchaseReturnTotals(): Promise<Map<string, number>> {
  const { organization } = await requireMembership();
  const supabase = await createClient();
  // Paged (Area C4); errors propagate instead of showing a
  // pre-return due computed from a truncated list.
  const data = await fetchAllPages<{
    purchase_id: string;
    refund_amount: number;
  }>(
    (from, to) =>
      supabase
        .from("purchase_returns")
        .select("id, purchase_id, refund_amount")
        .eq("organization_id", organization.id)
        .order("id", { ascending: true })
        .range(from, to) as PromiseLike<{
        data: { purchase_id: string; refund_amount: number }[] | null;
        error: { message?: string; code?: string } | null;
      }>,
  );
  const totals = new Map<string, number>();
  for (const row of data) {
    totals.set(
      row.purchase_id,
      (totals.get(row.purchase_id) ?? 0) + Number(row.refund_amount),
    );
  }
  return totals;
}
