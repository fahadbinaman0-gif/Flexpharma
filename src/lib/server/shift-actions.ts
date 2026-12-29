"use server";

import { revalidatePath } from "next/cache";
import {
  fail,
  mapDbError,
  type ErrorCode,
} from "@/lib/server/error-mapping";
import { requireUsableSubscription } from "@/lib/server/subscriptions";
import { createClient } from "@/lib/supabase/server";
import {
  AuthError,
  requirePermission,
  verifyBranchOwnership,
} from "@/lib/server/membership";
import {
  getShiftStateForBranch,
  type BranchShiftState,
} from "@/lib/server/shifts";
import {
  closeShiftSchema,
  openShiftSchema,
} from "@/lib/validation/shifts";

/**
 * Shift Server Actions (POS, migration 0042). Every action
 * re-validates input with Zod, resolves the organization from the
 * authenticated membership, and enforces the pos.sell role
 * server-side — the browser never decides organization_id, role or
 * any money total. The expected cash and variance are computed
 * inside close_shift() in NUMERIC; the browser only sends the
 * counted cash, and the counter preview uses the same formula from
 * src/lib/shifts.ts on server-loaded figures.
 */

export type ShiftActionResult =
  | { ok: true; shiftId?: string; close?: CloseShiftFigures }
  | { ok: false; error: string; errorCode?: ErrorCode };

export type CloseShiftFigures = {
  expectedCash: number;
  variance: number;
  cashSalesTotal: number;
  cashSalesCount: number;
  /** Ledger snapshot (migration 0055); null before it applies. */
  cashInTotal: number | null;
  cashOutTotal: number | null;
  cashExpensesTotal: number | null;
};


/**
 * Shift state for one branch, for the POS shift panel. A missing
 * shifts table (migration not applied yet) comes back as
 * available: false — the panel shows "not set up yet" instead of
 * crashing the counter.
 */
export async function getShiftStateAction(
  branchId: string,
): Promise<BranchShiftState> {
  try {
    return await getShiftStateForBranch(branchId);
  } catch (error) {
    if (error instanceof AuthError) {
      return { available: false, openShift: null, recent: [], canSeeAll: false };
    }
    throw error;
  }
}

export async function openShiftAction(input: {
  branchId: unknown;
  openingFloat: unknown;
}): Promise<ShiftActionResult> {
  try {
    await requirePermission("pos.sell");
    await requireUsableSubscription();
  } catch (error) {
    if (error instanceof AuthError) {
      return fail(
        error.errorCode === "subscriptionLocked" ||
          error.errorCode === "moduleDisabled"
          ? error.errorCode
          : "noPermissionOpenShift",
      );
    }
    throw error;
  }
  const parsed = openShiftSchema.safeParse(input);
  if (!parsed.success) {
    return fail("openingFloatInvalid");
  }
  try {
    await verifyBranchOwnership(parsed.data.branchId);
  } catch (error) {
    if (error instanceof AuthError) {
      return fail("branchNotYours");
    }
    throw error;
  }
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("open_shift", {
    p_branch_id: parsed.data.branchId,
    p_opening_float: parsed.data.openingFloat,
  });
  if (error || !data) {
    return fail(mapDbError(error, "shiftOpenFailed"));
  }
  revalidatePath("/pos");
  return { ok: true, shiftId: data as string };
}

export async function closeShiftAction(input: {
  shiftId: unknown;
  countedCash: unknown;
}): Promise<ShiftActionResult> {
  try {
    await requirePermission("pos.sell");
  } catch (error) {
    if (error instanceof AuthError) {
      return fail("noPermissionCloseShift");
    }
    throw error;
  }
  const parsed = closeShiftSchema.safeParse(input);
  if (!parsed.success) {
    return fail("countedCashInvalid");
  }
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("close_shift", {
    p_shift_id: parsed.data.shiftId,
    p_counted_cash: parsed.data.countedCash,
  });
  if (error || !data) {
    return fail(mapDbError(error, "shiftCloseFailed"));
  }
  const figures = data as unknown as {
    expected_cash: number;
    variance: number;
    cash_sales_total: number;
    cash_sales_count: number;
    cash_in_total?: number | null;
    cash_out_total?: number | null;
    cash_expenses_total?: number | null;
  };
  revalidatePath("/pos");
  revalidatePath("/pos/shifts");
  return {
    ok: true,
    close: {
      expectedCash: Number(figures.expected_cash),
      variance: Number(figures.variance),
      cashSalesTotal: Number(figures.cash_sales_total),
      cashSalesCount: Number(figures.cash_sales_count),
      cashInTotal:
        figures.cash_in_total == null ? null : Number(figures.cash_in_total),
      cashOutTotal:
        figures.cash_out_total == null
          ? null
          : Number(figures.cash_out_total),
      cashExpensesTotal:
        figures.cash_expenses_total == null
          ? null
          : Number(figures.cash_expenses_total),
    },
  };
}
