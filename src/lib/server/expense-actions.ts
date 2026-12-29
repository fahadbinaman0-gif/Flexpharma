"use server";

import { revalidatePath } from "next/cache";
import { fail, mapDbError } from "@/lib/server/error-mapping";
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
import type { PaymentMethod } from "@/lib/supabase/database.types";

const PAYMENT_METHODS: PaymentMethod[] = [
  "cash",
  "bkash",
  "nagad",
  "card",
  "other",
];

/**
 * Phase 6 Server Actions: expenses.
 * The server re-validates input with Zod, resolves the organization
 * from the authenticated membership, and enforces the expenses.manage
 * role server-side — the browser never decides organization_id, role
 * or amounts. Expenses are append-only: there is no edit or delete
 * action (a wrong entry is corrected by a new entry).
 */

async function notConfigured(): Promise<ActionResult> {
  return fail("notConfigured");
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
    return fail("checkForm");
  }
  // Payment method (migration 0055): cash expenses leave the shift
  // drawer, so how it was paid is part of the record. Anything
  // unrecognized is refused, never silently stored as cash.
  const methodRaw = String(formData.get("paymentMethod") ?? "cash");
  if (!PAYMENT_METHODS.includes(methodRaw as PaymentMethod)) {
    return fail("invalidPaymentMethod");
  }
  const paymentMethod = methodRaw as PaymentMethod;
  await verifyBranchOwnership(parsed.data.branchId);
  const supabase = await createClient();
  const insertRow = {
    organization_id: ctx.organization.id,
    branch_id: parsed.data.branchId,
    category: parsed.data.category,
    amount: parsed.data.amount,
    expense_date: parsed.data.expenseDate,
    note: parsed.data.note ?? null,
    created_by: ctx.user.id,
  };
  let { data, error } = await supabase
    .from("expenses")
    .insert({ ...insertRow, payment_method: paymentMethod })
    .select("id");
  if (error && error.message.includes("payment_method")) {
    // Before migration 0055 the column does not exist yet; saving
    // must still work (the method simply is not stored).
    ({ data, error } = await supabase
      .from("expenses")
      .insert(insertRow)
      .select("id"));
  }
  if (error || !data || data.length === 0) {
    return fail(mapDbError(error, "expenseSaveFailed"));
  }
  revalidatePath("/expenses");
  revalidatePath("/reports");
  redirectWithToast("/expenses");
}
