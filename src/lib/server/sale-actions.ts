"use server";

import { revalidatePath } from "next/cache";
import { redirectWithToast } from "@/lib/server/redirect-with-toast";
import { randomUUID } from "node:crypto";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { saleItemsToRpc, saleSchema } from "@/lib/validation/sales";
import { getSale } from "@/lib/server/sales";
import {
  requirePermission,
  verifyBranchOwnership,
} from "@/lib/server/membership";
import { requireUsableSubscription } from "@/lib/server/subscriptions";
import type { ActionResult } from "@/lib/server/auth-actions";

/**
 * Phase 5 Server Actions: POS sales and sale reversals.
 * Every action re-validates input with Zod, resolves the organization
 * from the authenticated membership, and enforces the pos.sell role
 * server-side — the browser never decides organization_id, role,
 * prices or any money total. Totals are computed inside create_sale()
 * in NUMERIC from the batch selling prices; the browser only sends
 * medicine ids and quantities.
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

export async function createSaleAction(
  formData: FormData,
): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return notConfigured();
  const ctx = await requirePermission("pos.sell");
  await requireUsableSubscription();
  let itemsRaw: unknown = null;
  try {
    itemsRaw = JSON.parse(String(formData.get("items") ?? "null"));
  } catch {
    return { ok: false, error: "The sale items could not be read." };
  }
  const parsed = saleSchema.safeParse({
    branchId: formData.get("branchId"),
    items: itemsRaw,
    discount: formData.get("discount") ?? 0,
    paymentMethod: formData.get("paymentMethod"),
    paidAmount: formData.get("paidAmount") ?? 0,
    customerName: formData.get("customerName"),
    customerPhone: formData.get("customerPhone"),
    customerId: formData.get("customerId"),
  });
  if (!parsed.success) {
    return { ok: false, error: "Check the sale — some details are missing or invalid." };
  }
  await verifyBranchOwnership(parsed.data.branchId);
  const keyRaw = String(formData.get("idempotencyKey") ?? "");
  const idempotencyKey =
    /^[0-9a-f-]{36}$/i.test(keyRaw) ? keyRaw : randomUUID();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_sale", {
    p_organization_id: ctx.organization.id,
    p_branch_id: parsed.data.branchId,
    p_items: saleItemsToRpc(parsed.data.items),
    p_discount: parsed.data.discount,
    p_payment_method: parsed.data.paymentMethod,
    p_paid_amount: parsed.data.paidAmount,
    p_customer_name: parsed.data.customerName ?? null,
    p_customer_phone: parsed.data.customerPhone ?? null,
    p_idempotency_key: idempotencyKey,
    p_customer_id: parsed.data.customerId ?? null,
  });
  if (error || !data) {
    return {
      ok: false,
      error: safeDbError(error?.message, "Could not complete the sale."),
    };
  }
  revalidatePath("/pos");
  revalidatePath("/sales");
  revalidatePath("/inventory");
  // The sale ends on its invoice, not the sale page and not the
  // counter: the invoice is what the counter prints for the
  // customer, and its Back to POS button is one tap back to the
  // counter for the next customer (see the invoice page).
  redirectWithToast(`/sales/${data}/invoice`, "order-completed");
}

export async function reverseSaleAction(
  saleId: string,
): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return notConfigured();
  await requirePermission("pos.sell");
  await requireUsableSubscription();
  const sale = await getSale(saleId);
  if (!sale) {
    return { ok: false, error: "Sale not found in your pharmacy." };
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("reverse_sale", {
    p_sale_id: saleId,
  });
  if (error) {
    return {
      ok: false,
      error: safeDbError(error.message, "Could not reverse the sale."),
    };
  }
  revalidatePath("/sales");
  revalidatePath(`/sales/${saleId}`);
  revalidatePath("/inventory");
  redirectWithToast(`/sales/${saleId}`);
}

/**
 * Form-action wrapper (see inventory-actions.ts): a form's `action`
 * prop must be a direct Server Action reference returning void — inline
 * `action={async () => {...}}` wrappers 500 the page in this Next.js
 * version (digest 1929004280, seen live on /medicines 2026-11-29).
 */
export async function reverseSaleFormAction(saleId: string): Promise<void> {
  await reverseSaleAction(saleId);
}
