import { createClient } from "@/lib/supabase/server";
import {
  requireMembership,
  verifyBranchOwnership,
} from "@/lib/server/membership";
import { listBranches } from "@/lib/server/inventory";
import {
  cashLedgerInShift,
  computeExpectedCashFromLedger,
  type ShiftCashLedger,
  type ShiftExpenseLike,
  type ShiftPaymentLike,
  type ShiftWindow,
} from "@/lib/shifts";
import type { ShiftRow } from "@/lib/supabase/database.types";

/**
 * Shift reads (server only, migration 0042). Every query is scoped
 * to the user's own organization, resolved from their authenticated
 * membership — the browser never supplies an organization_id. RLS
 * enforces the same scope in the database: Owner/Manager read every
 * staff member's shifts, Staff read only their own.
 *
 * The migration may not be applied yet in an environment where this
 * code runs (it ships in the same commit as the UI). A missing
 * `shifts` table must NOT 500 the POS: the readers return
 * `available: false` and the shift panel shows a clear "not set up
 * yet" state instead of fake data.
 */

const PAGE_SIZE = 1000;
const RECENT_LIMIT = 5;
const HISTORY_LIMIT = 50;

/** PostgREST code for "relation does not exist". */
function isMissingTable(error: { code?: string } | null): boolean {
  return error?.code === "42P01";
}

/** An open shift with its live cash position (computed now, not stored). */
export type OpenShiftLive = ShiftRow &
  ShiftCashLedger & {
    /** Legacy aliases of cashInCount / cashIn (pre-0055 displays). */
    cashSalesCount: number;
    cashSalesTotal: number;
    /** Float + cash in − cash out − cash expenses so far (0055). */
    expectedCashNow: number;
  };

export type BranchShiftState = {
  /** False when the shifts table does not exist yet. */
  available: boolean;
  /** The current user's open shift on this branch, if any. */
  openShift: OpenShiftLive | null;
  /** Recent closed shifts on this branch (own only for Staff). */
  recent: ShiftRow[];
  /** Owner/Manager see every staff member's shifts. */
  canSeeAll: boolean;
};

async function loadLedgerForShift(
  organizationId: string,
  shift: ShiftWindow,
): Promise<ShiftCashLedger> {
  const supabase = await createClient();
  const payments: ShiftPaymentLike[] = [];
  let from = 0;
  for (;;) {
    const { data, error } = await supabase
      .from("payments")
      .select("branch_id, created_by, direction, method, amount, created_at")
      .eq("organization_id", organizationId)
      .eq("branch_id", shift.branch_id)
      .eq("created_by", shift.opened_by ?? "")
      .eq("method", "cash")
      .gte("created_at", shift.opened_at)
      .order("created_at", { ascending: true })
      .order("id", { ascending: true })
      .range(from, from + PAGE_SIZE - 1);
    if (error || !data) break;
    payments.push(...(data as unknown as ShiftPaymentLike[]));
    if (data.length < PAGE_SIZE) break;
    from += PAGE_SIZE;
  }
  const expenses: ShiftExpenseLike[] = [];
  from = 0;
  for (;;) {
    const { data, error } = await supabase
      .from("expenses")
      .select("branch_id, created_by, payment_method, amount, created_at")
      .eq("organization_id", organizationId)
      .eq("branch_id", shift.branch_id)
      .eq("created_by", shift.opened_by ?? "")
      .eq("payment_method", "cash")
      .gte("created_at", shift.opened_at)
      .order("created_at", { ascending: true })
      .order("id", { ascending: true })
      .range(from, from + PAGE_SIZE - 1);
    // Before migration 0055 the payment_method column is missing:
    // cash expenses simply do not count yet, like the old preview.
    if (error || !data) break;
    expenses.push(...(data as unknown as ShiftExpenseLike[]));
    if (data.length < PAGE_SIZE) break;
    from += PAGE_SIZE;
  }
  // The pure helper re-checks window/branch/actor/method so the
  // live figure uses exactly the rule close_shift applies in SQL.
  return cashLedgerInShift(payments, expenses, shift);
}

/** The shift state for one branch, for the POS shift panel. */
export async function getShiftStateForBranch(
  branchId: string,
): Promise<BranchShiftState> {
  const ctx = await requireMembership();
  const canSeeAll =
    ctx.membership.role === "owner" || ctx.membership.role === "manager";
  const unavailable: BranchShiftState = {
    available: false,
    openShift: null,
    recent: [],
    canSeeAll,
  };
  try {
    await verifyBranchOwnership(branchId);
  } catch {
    return unavailable;
  }
  const supabase = await createClient();
  const openQuery = supabase
    .from("shifts")
    .select("*")
    .eq("organization_id", ctx.organization.id)
    .eq("branch_id", branchId)
    .eq("opened_by", ctx.user.id)
    .eq("status", "open")
    .order("opened_at", { ascending: false })
    .limit(1);
  const recentQuery = supabase
    .from("shifts")
    .select("*")
    .eq("organization_id", ctx.organization.id)
    .eq("branch_id", branchId)
    .eq("status", "closed")
    .order("closed_at", { ascending: false })
    .limit(RECENT_LIMIT);
  // Staff see only their own shifts (RLS enforces this too — the
  // filter is defence in depth, so a policy slip cannot leak rows).
  if (!canSeeAll) {
    recentQuery.eq("opened_by", ctx.user.id);
  }
  const [{ data: openData, error: openError }, { data: recentData, error: recentError }] =
    await Promise.all([openQuery, recentQuery]);
  if (
    (openError && isMissingTable(openError)) ||
    (recentError && isMissingTable(recentError))
  ) {
    return unavailable;
  }
  const openRow = (openData as unknown as ShiftRow[] | null)?.[0] ?? null;
  let openShift: OpenShiftLive | null = null;
  if (openRow) {
    const ledger = await loadLedgerForShift(ctx.organization.id, openRow);
    openShift = {
      ...openRow,
      ...ledger,
      cashSalesCount: ledger.cashInCount,
      cashSalesTotal: ledger.cashIn,
      expectedCashNow: computeExpectedCashFromLedger(
        Number(openRow.opening_float),
        ledger,
      ),
    };
  }
  return {
    available: true,
    openShift,
    recent: (recentData as unknown as ShiftRow[] | null) ?? [],
    canSeeAll,
  };
}

/** One closed shift for the history page, with display names resolved. */
export type ShiftHistoryEntry = ShiftRow & {
  branchName: string;
  /** True when the viewer opened this shift. */
  isOwn: boolean;
  /** The opener's name as snapshotted at open time; null when unknown. */
  openerName: string | null;
};

export type ShiftHistory = {
  available: boolean;
  shifts: ShiftHistoryEntry[];
  canSeeAll: boolean;
};

/** Recent closed shifts across all branches, newest first. */
export async function listShiftHistory(): Promise<ShiftHistory> {
  const ctx = await requireMembership();
  const canSeeAll =
    ctx.membership.role === "owner" || ctx.membership.role === "manager";
  const empty: ShiftHistory = { available: false, shifts: [], canSeeAll };
  const supabase = await createClient();
  let query = supabase
    .from("shifts")
    .select("*")
    .eq("organization_id", ctx.organization.id)
    .eq("status", "closed")
    .order("closed_at", { ascending: false })
    .limit(HISTORY_LIMIT);
  if (!canSeeAll) {
    query = query.eq("opened_by", ctx.user.id);
  }
  const { data, error } = await query;
  if (error) {
    if (isMissingTable(error)) return empty;
    return { available: true, shifts: [], canSeeAll };
  }
  const rows = (data as unknown as ShiftRow[] | null) ?? [];
  const branches = await listBranches();
  const branchNames = new Map(branches.map((b) => [b.id, b.name]));
  return {
    available: true,
    canSeeAll,
    shifts: rows.map((row) => ({
      ...row,
      branchName: branchNames.get(row.branch_id) ?? "",
      isOwn: row.opened_by === ctx.user.id,
      openerName: (row.opened_by_name ?? "").trim() || null,
    })),
  };
}
