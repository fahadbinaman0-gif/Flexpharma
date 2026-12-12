"use server";

import { revalidatePath } from "next/cache";
import { redirectWithToast } from "@/lib/server/redirect-with-toast";
import { randomUUID } from "node:crypto";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { findBelowCostLines } from "@/lib/below-cost";
import { saleItemsToRpc, saleSchema } from "@/lib/validation/sales";
import { getSale, listSellableMedicines } from "@/lib/server/sales";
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
  let itemsRaw: unknown = null;
  try {
    itemsRaw = JSON.parse(String(formData.get("items") ?? "null"));
  } catch {
    return { ok: false, error: "The sale items could not be read." };
  }
  const keyRaw = String(formData.get("idempotencyKey") ?? "");
  const result = await runCreateSale({
    branchId: formData.get("branchId"),
    items: itemsRaw,
    discount: formData.get("discount") ?? 0,
    paymentMethod: formData.get("paymentMethod"),
    paidAmount: formData.get("paidAmount") ?? 0,
    customerName: formData.get("customerName"),
    customerPhone: formData.get("customerPhone"),
    customerId: formData.get("customerId"),
    idempotencyKey: keyRaw,
  });
  if (!result.ok) return { ok: false, error: result.error };
  // The sale ends on its invoice, not the sale page and not the
  // counter: the invoice is what the counter prints for the
  // customer, and its Back to POS button is one tap back to the
  // counter for the next customer (see the invoice page).
  redirectWithToast(`/sales/${result.saleId}/invoice`, "order-completed");
}

/**
 * Offline sync, Phase 3 (2026-12-06): a sale the counter queued
 * while offline, sent now that the network is back. Same validation,
 * same permission and subscription checks, same `create_sale` RPC
 * and the same idempotency key the queue stored — a sync retried
 * after a flaky connection records the sale exactly once. Unlike
 * the counter action it does NOT redirect: the sync runs in the
 * background, and the caller (the POS screen) shows the invoice
 * link from the returned sale id. It also passes allowNegative:
 * the sale already happened, so if the stock ran out meanwhile
 * the sale stands and the shortfall goes negative (migration
 * 0041) instead of failing the sync.
 */
export async function syncOfflineSaleAction(payload: {
  branchId: string;
  items: unknown;
  discount: number;
  paymentMethod: string;
  paidAmount: number;
  customerName: string;
  customerPhone: string;
  customerId: string | null;
  idempotencyKey: string;
}): Promise<
  | { ok: true; saleId: string }
  | { ok: false; error: string }
> {
  const result = await runCreateSale({ ...payload, allowNegative: true });
  if (!result.ok) return { ok: false, error: result.error };
  return { ok: true, saleId: result.saleId };
}

/**
 * Current FEFO prices for the offline sync (2026-12-06): a queued
 * sale was priced when it was rung up, but the server reprices it
 * from the batches at the sync — and a batch can change meanwhile
 * (the 11:11 sales drained one Ace batch, so the 11:26 sale's Ace
 * came from a cheaper next batch and its server total came out
 * below the ৳525 the customer had already paid, which the RPC
 * rightly refuses). The sync recomputes each queued sale from
 * these prices before sending it, so a price move cannot strand a
 * sale that already happened. Plain rows, no redirect.
 */
export async function getSellablePricesAction(): Promise<
  { medicineId: string; unitPrice: number }[]
> {
  if (!isSupabaseConfigured()) return [];
  await requirePermission("pos.sell");
  const sellable = await listSellableMedicines();
  return sellable.map((entry) => ({
    medicineId: entry.medicine.id,
    unitPrice: entry.unitPrice,
  }));
}

/**
 * Below-cost check for roles without cost.view (Feature 8): the POS
 * screen cannot judge a cart itself when the purchase prices were
 * stripped from its payload, so it asks the server before
 * completing the sale. The answer is a single boolean — no price,
 * no loss, no per-line detail ever leaves the server — and the
 * counter shows a generic "selling below cost" warning without
 * amounts. Any failure answers "unknown" and the caller sells
 * anyway: the warning is advisory, the sale is the business.
 */
export async function checkBelowCostAction(
  formData: FormData,
): Promise<{ ok: boolean; belowCost?: boolean }> {
  if (!isSupabaseConfigured()) return { ok: false };
  try {
    await requirePermission("pos.sell");
  } catch {
    return { ok: false };
  }
  let itemsRaw: unknown = null;
  try {
    itemsRaw = JSON.parse(String(formData.get("items") ?? "null"));
  } catch {
    return { ok: false };
  }
  if (!Array.isArray(itemsRaw)) return { ok: false };
  const discount = Number(formData.get("discount") ?? 0);
  const sellable = await listSellableMedicines({ includeCost: true });
  const byId = new Map(sellable.map((entry) => [entry.medicine.id, entry]));
  const lines = itemsRaw.flatMap((raw) => {
    if (!raw || typeof raw !== "object") return [];
    const { medicineId, quantity } = raw as {
      medicineId?: unknown;
      quantity?: unknown;
    };
    if (typeof medicineId !== "string") return [];
    const entry = byId.get(medicineId);
    if (!entry || !entry.fefoBatch) return [];
    return [
      {
        id: medicineId,
        quantity: Number(quantity) || 0,
        unitPrice: entry.unitPrice,
        purchasePrice: entry.fefoBatch.purchasePrice,
      },
    ];
  });
  const flagged = findBelowCostLines(
    lines,
    Number.isFinite(discount) ? Math.max(0, discount) : 0,
  );
  return { ok: true, belowCost: flagged.length > 0 };
}

/**
 * Shared core of the counter sale and the offline sync: validate,
 * check the branch belongs to this pharmacy, run `create_sale`.
 * The RPC computes every total from the batch selling prices; the
 * browser never decides a price or a money total.
 */
async function runCreateSale(input: {
  branchId: unknown;
  items: unknown;
  discount: unknown;
  paymentMethod: unknown;
  paidAmount: unknown;
  customerName: unknown;
  customerPhone: unknown;
  customerId: unknown;
  idempotencyKey: string;
  // True only for the offline sync (migration 0041): a sale that
  // already happened at the counter stands even if the stock ran
  // out meanwhile — the shortfall goes negative on the earliest
  // unexpired batch. The counter sale never sets this.
  allowNegative?: boolean;
}): Promise<
  | { ok: true; saleId: string }
  | { ok: false; error: string }
> {
  if (!isSupabaseConfigured()) {
    return {
      ok: false,
      error:
        "Supabase is not configured yet. Ask the administrator to set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.",
    };
  }
  const ctx = await requirePermission("pos.sell");
  await requireUsableSubscription();
  const parsed = saleSchema.safeParse({
    branchId: input.branchId,
    items: input.items,
    discount: input.discount,
    paymentMethod: input.paymentMethod,
    paidAmount: input.paidAmount,
    customerName: input.customerName,
    customerPhone: input.customerPhone,
    customerId: input.customerId,
  });
  if (!parsed.success) {
    return { ok: false, error: "Check the sale — some details are missing or invalid." };
  }
  await verifyBranchOwnership(parsed.data.branchId);
  const idempotencyKey =
    /^[0-9a-f-]{36}$/i.test(input.idempotencyKey) ? input.idempotencyKey : randomUUID();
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
    p_allow_negative: input.allowNegative ?? false,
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
  return { ok: true, saleId: data as string };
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
