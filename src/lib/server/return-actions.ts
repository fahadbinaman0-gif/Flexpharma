"use server";

import { revalidatePath } from "next/cache";
import { redirectWithToast } from "@/lib/server/redirect-with-toast";
import { randomUUID } from "node:crypto";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import {
  purchaseReturnItemsToRpc,
  purchaseReturnSchema,
  saleReturnItemsToRpc,
  saleReturnSchema,
} from "@/lib/validation/returns";
import { getSale } from "@/lib/server/sales";
import { getPurchase, listPurchaseItems } from "@/lib/server/purchases";
import { requirePermission } from "@/lib/server/membership";
import { requireUsableSubscription } from "@/lib/server/subscriptions";
import type { ActionResult } from "@/lib/server/auth-actions";

/**
 * Phase 14 Server Actions: per-item sale returns and purchase returns.
 * Every action re-validates input with Zod, resolves the organization
 * from the authenticated membership, and enforces the role server-side
 * — the browser never decides organization_id, role, prices or any
 * money total. Refund amounts are computed inside the database RPCs
 * in NUMERIC from the sold/bought unit prices.
 *
 * Sale returns use pos.sell (the same people who sell can take a
 * return back); purchase returns use purchases.manage (Owner /
 * Manager only).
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

export async function createSaleReturnAction(
  formData: FormData,
): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return notConfigured();
  await requirePermission("pos.sell");
  await requireUsableSubscription();
  let itemsRaw: unknown = null;
  try {
    itemsRaw = JSON.parse(String(formData.get("items") ?? "null"));
  } catch {
    return { ok: false, error: "The return items could not be read." };
  }
  const parsed = saleReturnSchema.safeParse({
    saleId: formData.get("saleId"),
    items: itemsRaw,
    condition: formData.get("condition"),
  });
  if (!parsed.success) {
    return {
      ok: false,
      error: "Check the return — choose at least one item and a quantity.",
    };
  }
  const sale = await getSale(parsed.data.saleId);
  if (!sale) {
    return { ok: false, error: "Sale not found in your pharmacy." };
  }
  const keyRaw = String(formData.get("idempotencyKey") ?? "");
  const idempotencyKey =
    /^[0-9a-f-]{36}$/i.test(keyRaw) ? keyRaw : randomUUID();
  const supabase = await createClient();
  const { error } = await supabase.rpc("create_sale_return", {
    p_sale_id: parsed.data.saleId,
    p_items: saleReturnItemsToRpc(parsed.data.items),
    p_condition: parsed.data.condition,
    p_idempotency_key: idempotencyKey,
  });
  if (error) {
    return {
      ok: false,
      error: safeDbError(error.message, "Could not record the return."),
    };
  }
  revalidatePath("/sales");
  revalidatePath(`/sales/${parsed.data.saleId}`);
  revalidatePath("/inventory");
  redirectWithToast(`/sales/${parsed.data.saleId}`);
}

/**
 * Refund preview for the purchase return form (Feature 8): the
 * form shows the refund total for the quantities picked, but the
 * per-line purchase prices must never reach the browser for a
 * role without cost.view — so the total is computed here, from
 * the recorded prices, and only the aggregate comes back. A
 * failed preview answers "unknown" and the form shows "—": the
 * real refund is still computed server-side when the return is
 * recorded, so a failed preview never blocks a return.
 */
export async function previewPurchaseRefundAction(
  formData: FormData,
): Promise<{ ok: boolean; refundTotal?: number }> {
  if (!isSupabaseConfigured()) return { ok: false };
  try {
    await requirePermission("purchases.manage");
  } catch {
    return { ok: false };
  }
  let itemsRaw: unknown = null;
  try {
    itemsRaw = JSON.parse(String(formData.get("items") ?? "null"));
  } catch {
    return { ok: false };
  }
  const parsed = purchaseReturnSchema.safeParse({
    purchaseId: formData.get("purchaseId"),
    items: itemsRaw,
  });
  if (!parsed.success) return { ok: false };
  const purchase = await getPurchase(parsed.data.purchaseId);
  if (!purchase) return { ok: false };
  const items = await listPurchaseItems(parsed.data.purchaseId);
  const priceById = new Map(
    items.map((item) => [item.id, Number(item.purchase_price)]),
  );
  let total = 0;
  for (const line of parsed.data.items) {
    const price = priceById.get(line.purchaseItemId);
    if (price === undefined) return { ok: false };
    total += line.quantity * price;
  }
  return { ok: true, refundTotal: Math.round(total * 100) / 100 };
}

export async function createPurchaseReturnAction(
  formData: FormData,
): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return notConfigured();
  await requirePermission("purchases.manage");
  await requireUsableSubscription();
  let itemsRaw: unknown = null;
  try {
    itemsRaw = JSON.parse(String(formData.get("items") ?? "null"));
  } catch {
    return { ok: false, error: "The return items could not be read." };
  }
  const parsed = purchaseReturnSchema.safeParse({
    purchaseId: formData.get("purchaseId"),
    items: itemsRaw,
  });
  if (!parsed.success) {
    return {
      ok: false,
      error: "Check the return — choose at least one item and a quantity.",
    };
  }
  const purchase = await getPurchase(parsed.data.purchaseId);
  if (!purchase) {
    return { ok: false, error: "Purchase not found in your pharmacy." };
  }
  const keyRaw = String(formData.get("idempotencyKey") ?? "");
  const idempotencyKey =
    /^[0-9a-f-]{36}$/i.test(keyRaw) ? keyRaw : randomUUID();
  const supabase = await createClient();
  const { error } = await supabase.rpc("create_purchase_return", {
    p_purchase_id: parsed.data.purchaseId,
    p_items: purchaseReturnItemsToRpc(parsed.data.items),
    p_idempotency_key: idempotencyKey,
  });
  if (error) {
    return {
      ok: false,
      error: safeDbError(error.message, "Could not record the return."),
    };
  }
  revalidatePath("/purchases");
  revalidatePath(`/purchases/${parsed.data.purchaseId}`);
  revalidatePath("/inventory");
  redirectWithToast(`/purchases/${parsed.data.purchaseId}`);
}
