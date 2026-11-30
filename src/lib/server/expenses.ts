import { createClient } from "@/lib/supabase/server";
import { requireMembership } from "@/lib/server/membership";
import type { ExpenseRow } from "@/lib/supabase/database.types";

/**
 * Phase 6 read helpers (server only). Every query is scoped to the
 * user's own organization, resolved from their authenticated
 * membership — the browser never supplies an organization_id.
 * RLS enforces the same scope in the database.
 */

export async function listExpenses(
  branchId: string | null,
  from: string,
  to: string,
): Promise<ExpenseRow[]> {
  const { organization } = await requireMembership();
  const supabase = await createClient();
  let query = supabase
    .from("expenses")
    .select("*")
    .eq("organization_id", organization.id)
    .gte("expense_date", from)
    .lte("expense_date", to)
    .order("expense_date", { ascending: false })
    .order("created_at", { ascending: false });
  if (branchId) query = query.eq("branch_id", branchId);
  const { data, error } = await query;
  if (error || !data) return [];
  return data as ExpenseRow[];
}
