import { createClient } from "@/lib/supabase/server";
import { requireMembership } from "@/lib/server/membership";
import {
  fetchAllPages,
  fetchAllPagesInChunks,
} from "@/lib/server/fetch-all-pages";
import type {
  CustomerRow,
  PaymentRow,
  SaleRow,
} from "@/lib/supabase/database.types";

/**
 * Phase 16 read helpers (server only). Every query is scoped to the
 * user's own organization, resolved from their authenticated
 * membership — the browser never supplies an organization_id.
 * RLS enforces the same scope in the database.
 */

export function sanitizeCustomerTerm(term: string): string {
  // Like listMedicines: strip characters that would break ilike.
  return term.replace(/[%(),.]/g, " ").trim().slice(0, 100);
}

export async function listCustomers(): Promise<CustomerRow[]> {
  const { organization } = await requireMembership();
  const supabase = await createClient();
  // Paged (Area C4): name order + id tiebreak, errors propagate.
  return fetchAllPages<CustomerRow>(
    (from, to) =>
      supabase
        .from("customers")
        .select("*")
        .eq("organization_id", organization.id)
        .eq("is_active", true)
        .order("name", { ascending: true })
        .order("id", { ascending: true })
        .range(from, to) as PromiseLike<{
        data: CustomerRow[] | null;
        error: { message?: string; code?: string } | null;
      }>,
  );
}

export async function searchCustomers(term: string): Promise<CustomerRow[]> {
  const clean = sanitizeCustomerTerm(term);
  if (!clean) return [];
  const { organization } = await requireMembership();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("customers")
    .select("*")
    .eq("organization_id", organization.id)
    .eq("is_active", true)
    .or(`name.ilike.%${clean}%,phone.ilike.%${clean}%`)
    .order("name", { ascending: true })
    .order("id", { ascending: true })
    .limit(25);
  if (error || !data) return [];
  return data as CustomerRow[];
}

export async function getCustomer(
  customerId: string,
): Promise<CustomerRow | null> {
  const { organization } = await requireMembership();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("customers")
    .select("*")
    .eq("id", customerId)
    .eq("organization_id", organization.id)
    .single();
  if (error || !data) return null;
  return data as CustomerRow;
}

export async function listCustomerSales(
  customerId: string,
): Promise<SaleRow[]> {
  const { organization } = await requireMembership();
  const supabase = await createClient();
  return fetchAllPages<SaleRow>(
    (from, to) =>
      supabase
        .from("sales")
        .select("*")
        .eq("customer_id", customerId)
        .eq("organization_id", organization.id)
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .range(from, to) as PromiseLike<{
        data: SaleRow[] | null;
        error: { message?: string; code?: string } | null;
      }>,
  );
}

export async function getCustomerBalances(): Promise<
  Record<string, number>
> {
  const { organization } = await requireMembership();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("customer_balances", {
    p_organization_id: organization.id,
  });
  if (error || !data) return {};
  const balances: Record<string, number> = {};
  for (const row of data) {
    balances[row.customer_id] = row.outstanding;
  }
  return balances;
}

/** The canonical due for one sale (migration 0025 sale_due). */
export async function getSaleDue(saleId: string): Promise<number> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("sale_due", {
    p_sale_id: saleId,
  });
  if (error || data === null || data === undefined) return 0;
  return Number(data);
}

export async function listCustomerPayments(
  customerId: string,
): Promise<PaymentRow[]> {
  const sales = await listCustomerSales(customerId);
  if (sales.length === 0) return [];
  const { organization } = await requireMembership();
  const supabase = await createClient();
  // Chunked .in() + paging (Area C4).
  const rows = await fetchAllPagesInChunks<PaymentRow, string>(
    sales.map((sale) => sale.id),
    (chunk, from, to) =>
      supabase
        .from("payments")
        .select("*")
        .eq("reference_type", "sale")
        .in("reference_id", chunk)
        .eq("organization_id", organization.id)
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .range(from, to) as PromiseLike<{
        data: PaymentRow[] | null;
        error: { message?: string; code?: string } | null;
      }>,
  );
  return rows.sort((a, b) =>
    a.created_at === b.created_at
      ? b.id.localeCompare(a.id)
      : b.created_at.localeCompare(a.created_at),
  );
}
