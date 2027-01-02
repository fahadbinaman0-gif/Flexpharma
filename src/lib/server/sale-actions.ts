"use server";

import { revalidatePath } from "next/cache";
import { redirectWithToast } from "@/lib/server/redirect-with-toast";
import { randomUUID } from "node:crypto";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import {
  belowCostInputForTiers,
  findBelowCostLines,
  type PriceTier,
} from "@/lib/below-cost";
import { saleItemsToRpc, saleSchema } from "@/lib/validation/sales";
import { getSale, listSellableMedicines } from "@/lib/server/sales";
import {
  AuthError,
  requirePermission,
  verifyBranchOwnership,
} from "@/lib/server/membership";
import { fail } from "@/lib/server/error-mapping";
import { requireUsableSubscription } from "@/lib/server/subscriptions";
import { saveDueCustomer } from "@/lib/server/due-customer";
import { dueCustomerSchema } from "@/lib/validation/customers";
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

/**
 * Stable sync error code for a sale failure (Area C3): the
 * offline queue classifies retryable vs stuck from this code,
 * not from English message text. RPC messages are matched only
 * as the fallback for codes the database does not raise yet
 * (module_disabled / subscription_locked come from 0055).
 */
function saleErrorCode(
  message: string | undefined,
  dbCode?: string,
): string {
  const text = (message ?? "").toLowerCase();
  if (text.includes("module_disabled")) return "module_disabled";
  if (text.includes("subscription_locked")) return "subscription_locked";
  if (text.includes("not enough stock")) return "not_enough_stock";
  if (text.includes("payment cannot be more")) return "payment_exceeds_total";
  if (text.includes("branch not found")) return "branch_not_found";
  if (text.includes("customer not found")) return "customer_not_found";
  if (text.includes("medicine not found")) return "medicine_not_found";
  if (text.includes("only pharmacy members") || text.includes("not authenticated"))
    return "not_a_member";
  if (dbCode === "23514" || text.includes("invalid") || text.includes("must be"))
    return "invalid_sale";
  return "server_error";
}

export async function createSaleAction(
  formData: FormData,
): Promise<
  { ok: true; saleId: string } | { ok: false; error: string }
> {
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
    expectedOrganizationId:
      String(formData.get("expectedOrganizationId") ?? "") || null,
    // Due sale to a new customer: details ride with the sale so
    // customer + sale complete in one request (2026-12-19).
    newDueCustomer: formData.get("dueCustomerName")
      ? {
          name: String(formData.get("dueCustomerName") ?? ""),
          phone: String(formData.get("dueCustomerPhone") ?? ""),
          address: String(formData.get("dueCustomerAddress") ?? ""),
        }
      : null,
  });
  if (!result.ok) return { ok: false, error: result.error };
  // Return the sale id and let the POS navigate client-side.
  // A server redirect() here throws NEXT_REDIRECT through the
  // client's retry wrapper, which read every successful sale
  // as a lost response: it showed "Connection slow — trying
  // again", re-ran this action twice more (idempotent, so no
  // duplicate) and reloaded the invoice (owner 2027-01-01).
  return { ok: true, saleId: result.saleId };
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
  newDueCustomer?: { name: string; phone: string; address: string } | null;
  /** Pharmacy the sale was queued under; mismatch refuses (C3). */
  expectedOrganizationId?: string | null;
}): Promise<
  | { ok: true; saleId: string }
  | { ok: false; error: string; errorCode: string }
> {
  const result = await runCreateSale({ ...payload, allowNegative: true });
  if (!result.ok)
    return { ok: false, error: result.error, errorCode: result.errorCode };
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
export async function getSellablePricesAction(
  branchId?: string,
  expectedOrganizationId?: string | null,
): Promise<
  { medicineId: string; unitPrice: number; priceTiers: PriceTier[] }[]
> {
  if (!isSupabaseConfigured()) return [];
  const ctx = await requirePermission("pos.sell");
  if (
    expectedOrganizationId &&
    expectedOrganizationId !== ctx.organization.id
  ) {
    return [];
  }
  if (branchId) await verifyBranchOwnership(branchId);
  const sellable = await listSellableMedicines({ branchId });
  return sellable.map((entry) => ({
    medicineId: entry.medicine.id,
    unitPrice: entry.unitPrice,
    priceTiers: entry.priceTiers,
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
  let ctx;
  try {
    ctx = await requirePermission("pos.sell");
  } catch {
    return { ok: false };
  }
  const expectedOrganizationId =
    String(formData.get("expectedOrganizationId") ?? "") || null;
  if (
    expectedOrganizationId &&
    expectedOrganizationId !== ctx.organization.id
  ) {
    return { ok: false };
  }
  const branchId = String(formData.get("branchId") ?? "") || undefined;
  let itemsRaw: unknown = null;
  try {
    itemsRaw = JSON.parse(String(formData.get("items") ?? "null"));
  } catch {
    return { ok: false };
  }
  if (!Array.isArray(itemsRaw)) return { ok: false };
  const items = itemsRaw.flatMap((raw) => {
    if (!raw || typeof raw !== "object") return [];
    const { medicineId, quantity } = raw as {
      medicineId?: unknown;
      quantity?: unknown;
    };
    if (typeof medicineId !== "string") return [];
    const qty = Number(quantity) || 0;
    return qty > 0 ? [{ medicineId, quantity: qty }] : [];
  });
  if (items.length === 0) return { ok: true, belowCost: false };
  const discountRaw = Number(formData.get("discount") ?? 0);
  const discount = Number.isFinite(discountRaw)
    ? Math.max(0, discountRaw)
    : 0;
  if (branchId) {
    try {
      await verifyBranchOwnership(branchId);
    } catch {
      return { ok: false };
    }
  }
  // Narrow RPC (migration 0055): check_below_cost(org, branch,
  // medicine, unit_price) -> boolean; cost never leaves the DB.
  // The unit price sent is each line's blended tier price after
  // its discount share, so split batches and discounts count.
  // Caveat: the RPC checks ANY sellable batch in the branch, so
  // an expensive later batch can warn even when the allocated
  // tiers are fine — advisory only, the counter can sell anyway.
  // Before 0055 the RPC is missing: fall back to the exact
  // per-tier computation (includeCost sellable, branch-scoped).
  const sellable = await listSellableMedicines({
    includeCost: true,
    branchId,
  });
  const byId = new Map(sellable.map((entry) => [entry.medicine.id, entry]));
  const lines = items.flatMap((item) => {
    const entry = byId.get(item.medicineId);
    if (!entry) return [];
    return [
      belowCostInputForTiers(item.medicineId, entry.priceTiers, item.quantity),
    ];
  });
  if (branchId && lines.length > 0) {
    const subtotal = lines.reduce(
      (sum, line) =>
        sum +
        (line.allocations ?? []).reduce(
          (acc, alloc) => acc + alloc.quantity * alloc.unitPrice,
          0,
        ),
      0,
    );
    const supabase = await createClient();
    const rpc = supabase.rpc as unknown as (
      fn: string,
      args: Record<string, unknown>,
    ) => PromiseLike<{
      data: unknown;
      error: { message?: string; code?: string } | null;
    }>;
    let rpcMissing = false;
    for (const line of lines) {
      const lineTotal = (line.allocations ?? []).reduce(
        (acc, alloc) => acc + alloc.quantity * alloc.unitPrice,
        0,
      );
      const share =
        subtotal > 0 ? Math.min(discount, subtotal) * (lineTotal / subtotal) : 0;
      const effectiveUnitPrice =
        line.quantity > 0 ? (lineTotal - share) / line.quantity : 0;
      const { data, error } = await rpc("check_below_cost", {
        p_organization_id: ctx.organization.id,
        p_branch_id: branchId,
        p_medicine_id: line.id,
        p_unit_price: Math.round(effectiveUnitPrice * 100) / 100,
      });
      if (error) {
        if (error.code === "PGRST202" || error.code === "42883") {
          rpcMissing = true;
          break;
        }
        return { ok: false };
      }
      if (data === true) return { ok: true, belowCost: true };
    }
    if (!rpcMissing) return { ok: true, belowCost: false };
  }
  const flagged = findBelowCostLines(lines, discount);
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
  // Due sale to a new customer (2026-12-19): save/reuse the
  // Credit customer and ring the sale in this one request.
  newDueCustomer?: { name: string; phone: string; address: string } | null;
  // True only for the offline sync (migration 0041): a sale that
  // already happened at the counter stands even if the stock ran
  // out meanwhile — the shortfall goes negative on the earliest
  // unexpired batch. The counter sale never sets this.
  allowNegative?: boolean;
  // Pharmacy the sale was queued/rung under (Area C3): when set,
  // a different signed-in pharmacy refuses instead of recording
  // the sale under the wrong organization.
  expectedOrganizationId?: string | null;
}): Promise<
  | { ok: true; saleId: string }
  | { ok: false; error: string; errorCode: string }
> {
  if (!isSupabaseConfigured()) {
    return {
      ok: false,
      error:
        "Supabase is not configured yet. Ask the administrator to set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.",
      errorCode: "server_error",
    };
  }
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
    return {
      ok: false,
      error: "Check the sale — some details are missing or invalid.",
      errorCode: "invalid_sale",
    };
  }
  const dueParsed = input.newDueCustomer
    ? dueCustomerSchema.safeParse(input.newDueCustomer)
    : null;
  if (dueParsed && !dueParsed.success) {
    return {
      ok: false,
      error: "Due sale needs the customer name, a valid phone number and an address.",
      errorCode: "invalid_sale",
    };
  }
  // Permission, subscription and branch checks in parallel: they
  // share the per-request cached user/membership, so the counter
  // waits for the slowest one, not the sum of all three
  // ("Completing sale…" slow, owner 2026-12-19). A new due
  // customer also needs customers.manage — checked here, in the
  // same request, with the friendly refusal the standalone
  // customer save used to return.
  // A refused check returns a coded { ok: false } like every
  // other sale failure instead of throwing into the counter's
  // generic connection error (owner 2026-12-31: a thrown check
  // read as "check your connection" even when the real reason
  // was permission/subscription/branch). Auth semantics are
  // unchanged — the same checks refuse the same sales.
  let ctx: Awaited<ReturnType<typeof requirePermission>>;
  let canManageCustomers: boolean;
  try {
    [ctx, canManageCustomers] = await Promise.all([
      requirePermission("pos.sell"),
      dueParsed
        ? requirePermission("customers.manage").then(
            () => true,
            () => false,
          )
        : Promise.resolve(true),
      requireUsableSubscription(),
      verifyBranchOwnership(parsed.data.branchId),
    ]);
  } catch (error) {
    if (error instanceof AuthError) {
      const failure = await fail(error.errorCode);
      return {
        ok: false,
        error: failure.error,
        errorCode:
          error.errorCode === "subscriptionLocked"
            ? "subscription_locked"
            : error.errorCode === "moduleDisabled" ||
                error.errorCode === "forbidden"
              ? "module_disabled"
              : error.errorCode === "branchNotFound" ||
                  error.errorCode === "branchNotYours"
                ? "branch_not_found"
                : error.code === "unauthenticated" ||
                    error.code === "no-membership"
                  ? "not_a_member"
                  : "server_error",
      };
    }
    const failure = await fail("generic");
    return { ok: false, error: failure.error, errorCode: "server_error" };
  }
  if (
    input.expectedOrganizationId &&
    input.expectedOrganizationId !== ctx.organization.id
  ) {
    return {
      ok: false,
      error: "This sale belongs to a different pharmacy.",
      errorCode: "organization_mismatch",
    };
  }
  if (dueParsed && !canManageCustomers) {
    return {
      ok: false,
      error:
        "You cannot add a new due customer — ask the owner, or pick an existing customer.",
      errorCode: "module_disabled",
    };
  }
  const idempotencyKey =
    /^[0-9a-f-]{36}$/i.test(input.idempotencyKey) ? input.idempotencyKey : randomUUID();
  const supabase = await createClient();
  if (dueParsed) {
    // One transaction (migration 0052): reuse-or-create the
    // Credit customer by phone, then create_sale against them.
    // Any failure falls back to the two-step server path below in
    // this same request — the transaction rolled back, the
    // idempotency key is unchanged, and the fallback reuses the
    // customer by phone, so nothing is recorded twice. This also
    // keeps the sale working before 0052 is applied.
    const { data: dueData, error: dueError } = await supabase.rpc(
      "create_sale_with_due_customer",
      {
        p_organization_id: ctx.organization.id,
        p_branch_id: parsed.data.branchId,
        p_items: saleItemsToRpc(parsed.data.items),
        p_discount: parsed.data.discount,
        p_payment_method: parsed.data.paymentMethod,
        p_paid_amount: parsed.data.paidAmount,
        p_idempotency_key: idempotencyKey,
        p_allow_negative: input.allowNegative ?? false,
        p_customer_name: dueParsed.data.name,
        p_customer_phone: dueParsed.data.phone,
        p_customer_address: dueParsed.data.address,
      },
    );
    const dueSaleId =
      !dueError && dueData && typeof dueData === "object"
        ? (dueData as { sale_id?: unknown }).sale_id
        : null;
    if (typeof dueSaleId === "string" && dueSaleId) {
      revalidatePath("/pos");
      revalidatePath("/sales");
      revalidatePath("/inventory");
      revalidatePath("/customers");
      return { ok: true, saleId: dueSaleId };
    }
    // Fallback only when the RPC itself is missing (pre-0052).
    // A real sale error (stock, payment) must surface as-is —
    // saving the customer first would leave an orphan (audit).
    const rpcMissing =
      dueError?.code === "PGRST202" || dueError?.code === "42883";
    if (dueError && !rpcMissing) {
      return {
        ok: false,
        error: safeDbError(dueError.message, "Could not complete this sale."),
        errorCode: saleErrorCode(dueError.message, dueError.code),
      };
    }
    const saved = await saveDueCustomer(ctx.organization.id, dueParsed.data);
    if (!saved.ok)
      return {
        ok: false,
        error: saved.error,
        errorCode: saleErrorCode(saved.error),
      };
    parsed.data.customerId = saved.customer.id;
    parsed.data.customerName = saved.customer.name;
    parsed.data.customerPhone = saved.customer.phone ?? dueParsed.data.phone;
    revalidatePath("/customers");
  }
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
      errorCode: saleErrorCode(error?.message, error?.code),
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
