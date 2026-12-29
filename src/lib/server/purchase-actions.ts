"use server";

import { revalidatePath } from "next/cache";
import { fail, mapDbError } from "@/lib/server/error-mapping";
import { redirectWithToast } from "@/lib/server/redirect-with-toast";
import { randomUUID } from "node:crypto";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import {
  purchaseItemsToRpc,
  purchasePaymentSchema,
  purchaseSchema,
  supplierSchema,
} from "@/lib/validation/purchases";
import { getPurchase, getSupplier } from "@/lib/server/purchases";
import {
  requirePermission,
  verifyBranchOwnership,
} from "@/lib/server/membership";
import { requireUsableSubscription } from "@/lib/server/subscriptions";
import type { ActionResult } from "@/lib/server/auth-actions";

/**
 * Phase 4 Server Actions: suppliers, purchases, purchase payments.
 * Every action re-validates input with Zod, resolves the organization
 * from the authenticated membership, and enforces the Owner/Manager
 * role server-side — the browser never decides organization_id, role
 * or any money total. Totals are computed inside the database RPCs
 * in NUMERIC; stock changes only through the ledger on confirm.
 */

async function notConfigured(): Promise<ActionResult> {
  return fail("notConfigured");
}


export async function createSupplierAction(
  formData: FormData,
): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return notConfigured();
  const ctx = await requirePermission("suppliers.manage");
  await requireUsableSubscription();
  const parsed = supplierSchema.safeParse({
    name: formData.get("name"),
    phone: formData.get("phone"),
    contactPerson: formData.get("contactPerson"),
    address: formData.get("address"),
  });
  if (!parsed.success) {
    return fail("checkForm");
  }
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("suppliers")
    .insert({
      organization_id: ctx.organization.id,
      name: parsed.data.name,
      phone: parsed.data.phone ?? null,
      contact_person: parsed.data.contactPerson ?? null,
      address: parsed.data.address ?? null,
    })
    .select("id");
  if (error || !data || data.length === 0) {
    return fail(mapDbError(error, "supplierSaveFailed"));
  }
  revalidatePath("/suppliers");
  redirectWithToast("/suppliers");
}

export async function updateSupplierAction(
  supplierId: string,
  formData: FormData,
): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return notConfigured();
  const ctx = await requirePermission("suppliers.manage");
  await requireUsableSubscription();
  const existing = await getSupplier(supplierId);
  if (!existing) {
    return fail("supplierNotFound");
  }
  const parsed = supplierSchema.safeParse({
    name: formData.get("name"),
    phone: formData.get("phone"),
    contactPerson: formData.get("contactPerson"),
    address: formData.get("address"),
  });
  if (!parsed.success) {
    return fail("checkForm");
  }
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("suppliers")
    .update({
      name: parsed.data.name,
      phone: parsed.data.phone ?? null,
      contact_person: parsed.data.contactPerson ?? null,
      address: parsed.data.address ?? null,
    })
    .eq("id", supplierId)
    .eq("organization_id", ctx.organization.id)
    .select("id");
  if (error || !data || data.length === 0) {
    return fail(
      error ? mapDbError(error, "supplierSaveFailed") : "supplierNotFound",
    );
  }
  revalidatePath("/suppliers");
  revalidatePath(`/suppliers/${supplierId}`);
  redirectWithToast(`/suppliers/${supplierId}`);
}

export async function deactivateSupplierAction(
  supplierId: string,
): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return notConfigured();
  const ctx = await requirePermission("suppliers.manage");
  await requireUsableSubscription();
  const existing = await getSupplier(supplierId);
  if (!existing) {
    return fail("supplierNotFound");
  }
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("suppliers")
    .update({ is_active: false })
    .eq("id", supplierId)
    .eq("organization_id", ctx.organization.id)
    .select("id");
  if (error || !data || data.length === 0) {
    return fail(
      error
        ? mapDbError(error, "supplierDeactivateFailed")
        : "supplierNotFound",
    );
  }
  revalidatePath("/suppliers");
  redirectWithToast("/suppliers");
}

export async function createPurchaseAction(
  formData: FormData,
): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return notConfigured();
  const ctx = await requirePermission("purchases.manage");
  await requireUsableSubscription();
  let itemsRaw: unknown = null;
  try {
    itemsRaw = JSON.parse(String(formData.get("items") ?? "null"));
  } catch {
    return fail("itemsUnreadable");
  }
  const parsed = purchaseSchema.safeParse({
    supplierId: formData.get("supplierId"),
    branchId: formData.get("branchId"),
    invoiceNo: formData.get("invoiceNo"),
    invoiceTotal: formData.get("invoiceTotal"),
    items: itemsRaw,
  });
  if (!parsed.success) {
    return fail("checkForm");
  }
  await verifyBranchOwnership(parsed.data.branchId);
  const supplier = await getSupplier(parsed.data.supplierId);
  if (!supplier) {
    return fail("supplierNotFound");
  }
  const keyRaw = String(formData.get("idempotencyKey") ?? "");
  const idempotencyKey =
    /^[0-9a-f-]{36}$/i.test(keyRaw) ? keyRaw : randomUUID();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_purchase_draft", {
    p_organization_id: ctx.organization.id,
    p_branch_id: parsed.data.branchId,
    p_supplier_id: parsed.data.supplierId,
    p_invoice_no: parsed.data.invoiceNo,
    p_items: purchaseItemsToRpc(parsed.data.items),
    p_idempotency_key: idempotencyKey,
    p_invoice_total: parsed.data.invoiceTotal ?? null,
  });
  if (error || !data) {
    return fail(mapDbError(error, "purchaseCreateFailed"));
  }
  revalidatePath("/purchases");
  redirectWithToast(`/purchases/${data}`);
}

export async function confirmPurchaseAction(
  purchaseId: string,
): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return notConfigured();
  await requirePermission("purchases.manage");
  await requireUsableSubscription();
  const purchase = await getPurchase(purchaseId);
  if (!purchase) {
    return fail("purchaseNotFound");
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("confirm_purchase", {
    p_purchase_id: purchaseId,
  });
  if (error) {
    return fail(mapDbError(error, "purchaseConfirmFailed"));
  }
  revalidatePath("/purchases");
  revalidatePath(`/purchases/${purchaseId}`);
  revalidatePath("/inventory");
  redirectWithToast(`/purchases/${purchaseId}`);
}

export async function recordPurchasePaymentAction(
  formData: FormData,
): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return notConfigured();
  await requirePermission("purchases.manage");
  await requireUsableSubscription();
  const parsed = purchasePaymentSchema.safeParse({
    purchaseId: formData.get("purchaseId"),
    method: formData.get("method"),
    amount: formData.get("amount"),
    note: formData.get("note"),
  });
  if (!parsed.success) {
    return fail("checkForm");
  }
  const purchase = await getPurchase(parsed.data.purchaseId);
  if (!purchase) {
    return fail("purchaseNotFound");
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("record_purchase_payment", {
    p_purchase_id: parsed.data.purchaseId,
    p_method: parsed.data.method,
    p_amount: parsed.data.amount,
    p_note: parsed.data.note ?? null,
    p_idempotency_key: randomUUID(),
  });
  if (error) {
    return fail(mapDbError(error, "purchasePaymentFailed"));
  }
  revalidatePath("/purchases");
  revalidatePath(`/purchases/${parsed.data.purchaseId}`);
  redirectWithToast(`/purchases/${parsed.data.purchaseId}`);
}

export async function reversePurchaseAction(
  purchaseId: string,
): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return notConfigured();
  await requirePermission("purchases.manage");
  await requireUsableSubscription();
  const purchase = await getPurchase(purchaseId);
  if (!purchase) {
    return fail("purchaseNotFound");
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("reverse_purchase", {
    p_purchase_id: purchaseId,
  });
  if (error) {
    return fail(mapDbError(error, "purchaseReverseFailed"));
  }
  revalidatePath("/purchases");
  revalidatePath(`/purchases/${purchaseId}`);
  revalidatePath("/inventory");
  redirectWithToast(`/purchases/${purchaseId}`);
}

/**
 * Form-action wrappers (see inventory-actions.ts): a form's `action`
 * prop must be a direct Server Action reference returning void — inline
 * `action={async () => {...}}` wrappers 500 the page in this Next.js
 * version (digest 1929004280, seen live on /medicines 2026-11-29).
 */
export async function confirmPurchaseFormAction(
  purchaseId: string,
): Promise<void> {
  await confirmPurchaseAction(purchaseId);
}

export async function reversePurchaseFormAction(
  purchaseId: string,
): Promise<void> {
  await reversePurchaseAction(purchaseId);
}

export async function deactivateSupplierFormAction(
  supplierId: string,
): Promise<void> {
  await deactivateSupplierAction(supplierId);
}
