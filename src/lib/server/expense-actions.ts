"use server";

import { revalidatePath } from "next/cache";
import { redirectWithToast } from "@/lib/server/redirect-with-toast";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { expenseSchema } from "@/lib/validation/expenses";
import {
  requirePermission,
  verifyBranchOwnership,
} from "@/lib/server/membership";
import { requireUsableSubscription } from "@/lib/server/subscriptions";
import type { ActionResult } from "@/lib/server/auth-actions";

/**
 * Phase 6 Server Actions: expenses.
 * The server re-validates input with Zod, resolves the organization
 * from the authenticated membership, and enforces the expenses.manage
 * role server-side — the browser never decides organization_id, role
 * or amounts. Expenses are append-only: there is no edit or delete
 * action (a wrong entry is corrected by a new entry).
 */

function notConfigured(): ActionResult {
  return {
    ok: false,
    error:
      "Supabase is not configured yet. Ask the administrator to set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.",
  };
}

function safeDbError(message: string | undefined, fallback: string): string {
  if (!message || message.length > 200) return fallback;
  return message;
}

export async function createExpenseAction(
  formData: FormData,
): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return notConfigured();
  const ctx = await requirePermission("expenses.manage");
  await requireUsableSubscription();
  const parsed = expenseSchema.safeParse({
    branchId: formData.get("branchId"),
    category: formData.get("category"),
    amount: formData.get("amount"),
    expenseDate: formData.get("expenseDate"),
    note: formData.get("note"),
  });
  if (!parsed.success) {
    return { ok: false, error: "Check the form — some details are missing or invalid." };
  }
  await verifyBranchOwnership(parsed.data.branchId);
  const supabase = await createClient();
  const { error } = await supabase.from("expenses").insert({
    organization_id: ctx.organization.id,
    branch_id: parsed.data.branchId,
    category: parsed.data.category,
    amount: parsed.data.amount,
    expense_date: parsed.data.expenseDate,
    note: parsed.data.note ?? null,
    created_by: ctx.user.id,
  });
  if (error) {
    return {
      ok: false,
      error: safeDbError(error.message, "Could not save the expense."),
    };
  }
  revalidatePath("/expenses");
  revalidatePath("/reports");
  redirectWithToast("/expenses");
}
