"use server";

import { revalidatePath } from "next/cache";
import { redirectWithToast } from "@/lib/server/redirect-with-toast";
import { randomUUID } from "node:crypto";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import {
  customerSchema,
  duePaymentSchema,
} from "@/lib/validation/customers";
import {
  getCustomer,
  listCustomers,
  searchCustomers,
} from "@/lib/server/customers";
import { getSale } from "@/lib/server/sales";
import {
  requireMembership,
  requirePermission,
} from "@/lib/server/membership";
import { requireUsableSubscription } from "@/lib/server/subscriptions";
import type { ActionResult } from "@/lib/server/auth-actions";
import type { CustomerRow } from "@/lib/supabase/database.types";

/**
 * Phase 16 Server Actions: customers.
 * Every action re-validates input with Zod, resolves the organization
 * from the authenticated membership, and enforces the Owner/Manager
 * role server-side — the browser never decides organization_id or
 * role. A customer is deactivated, never deleted.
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

export async function createCustomerAction(
  formData: FormData,
): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return notConfigured();
  const ctx = await requirePermission("customers.manage");
  const parsed = customerSchema.safeParse({
    name: formData.get("name"),
    phone: formData.get("phone"),
    address: formData.get("address"),
    notes: formData.get("notes"),
  });
  if (!parsed.success) {
    return { ok: false, error: "Check the form — some details are missing or invalid." };
  }
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("customers")
    .insert({
      organization_id: ctx.organization.id,
      name: parsed.data.name,
      phone: parsed.data.phone ?? null,
      address: parsed.data.address ?? null,
      notes: parsed.data.notes ?? null,
    })
    .select("id")
    .single();
  if (error || !data) {
    return {
      ok: false,
      error: safeDbError(error?.message, "Could not save the customer."),
    };
  }
  revalidatePath("/customers");
  redirectWithToast(`/customers/${data.id}`);
}

export async function updateCustomerAction(
  customerId: string,
  formData: FormData,
): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return notConfigured();
  const ctx = await requirePermission("customers.manage");
  const existing = await getCustomer(customerId);
  if (!existing) {
    return { ok: false, error: "Customer not found in your pharmacy." };
  }
  const parsed = customerSchema.safeParse({
    name: formData.get("name"),
    phone: formData.get("phone"),
    address: formData.get("address"),
    notes: formData.get("notes"),
  });
  if (!parsed.success) {
    return { ok: false, error: "Check the form — some details are missing or invalid." };
  }
  const supabase = await createClient();
  const { error } = await supabase
    .from("customers")
    .update({
      name: parsed.data.name,
      phone: parsed.data.phone ?? null,
      address: parsed.data.address ?? null,
      notes: parsed.data.notes ?? null,
    })
    .eq("id", customerId)
    .eq("organization_id", ctx.organization.id);
  if (error) {
    return {
      ok: false,
      error: safeDbError(error.message, "Could not save the customer."),
    };
  }
  revalidatePath("/customers");
  revalidatePath(`/customers/${customerId}`);
  redirectWithToast(`/customers/${customerId}`);
}

export async function deactivateCustomerAction(
  customerId: string,
): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return notConfigured();
  const ctx = await requirePermission("customers.manage");
  const existing = await getCustomer(customerId);
  if (!existing) {
    return { ok: false, error: "Customer not found in your pharmacy." };
  }
  const supabase = await createClient();
  const { error } = await supabase
    .from("customers")
    .update({ is_active: false })
    .eq("id", customerId)
    .eq("organization_id", ctx.organization.id);
  if (error) {
    return {
      ok: false,
      error: safeDbError(error.message, "Could not deactivate the customer."),
    };
  }
  revalidatePath("/customers");
  redirectWithToast("/customers");
}

/**
 * Form-action wrapper (see inventory-actions.ts): a form's `action`
 * prop must be a direct Server Action reference returning void — inline
 * `action={async () => {...}}` wrappers 500 the page in this Next.js
 * version (digest 1929004280, seen live on /medicines 2026-11-29).
 */
export async function deactivateCustomerFormAction(
  customerId: string,
): Promise<void> {
  await deactivateCustomerAction(customerId);
}

/**
 * Customer search for the POS picker (Phase 16 part 2). Returns plain
 * rows, no redirect — the POS screen calls it while the cashier types.
 * Any active member may search (staff sell at the counter too).
 */
export async function searchCustomersAction(
  term: string,
): Promise<Pick<CustomerRow, "id" | "name" | "phone">[]> {
  if (!isSupabaseConfigured()) return [];
  await requireMembership();
  const rows = await searchCustomers(term);
  return rows.map((row) => ({ id: row.id, name: row.name, phone: row.phone }));
}

/**
 * Full customer list for the offline snapshot (Phase 2, 2026-12-06).
 * The POS screen refreshes it while online and stores it in
 * IndexedDB, so the picker still finds customers offline. Plain
 * rows, no redirect — same shape as the picker search returns.
 */
export async function getOfflineCustomersAction(): Promise<
  Pick<CustomerRow, "id" | "name" | "phone">[]
> {
  if (!isSupabaseConfigured()) return [];
  await requireMembership();
  const rows = await listCustomers();
  return rows.map((row) => ({ id: row.id, name: row.name, phone: row.phone }));
}

/**
 * Record a due payment against one sale (Phase 16 part 2, baki).
 * The database RPC is the authority on the due: it refuses an amount
 * above what is owed, a returned sale, and a sale with no customer.
 */
export async function recordDuePaymentAction(
  formData: FormData,
): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return notConfigured();
  await requirePermission("pos.sell");
  await requireUsableSubscription();
  const parsed = duePaymentSchema.safeParse({
    saleId: formData.get("saleId"),
    method: formData.get("method"),
    amount: formData.get("amount"),
    note: formData.get("note"),
  });
  if (!parsed.success) {
    return { ok: false, error: "Check the payment — some details are missing or invalid." };
  }
  const sale = await getSale(parsed.data.saleId);
  if (!sale) {
    return { ok: false, error: "Sale not found in your pharmacy." };
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("record_due_payment", {
    p_sale_id: parsed.data.saleId,
    p_method: parsed.data.method,
    p_amount: parsed.data.amount,
    p_note: parsed.data.note ?? null,
    p_idempotency_key: randomUUID(),
  });
  if (error) {
    return {
      ok: false,
      error: safeDbError(error.message, "Could not record the due payment."),
    };
  }
  revalidatePath("/sales");
  revalidatePath(`/sales/${parsed.data.saleId}`);
  if (sale.customer_id) {
    revalidatePath("/customers");
    revalidatePath(`/customers/${sale.customer_id}`);
  }
  redirectWithToast(`/sales/${parsed.data.saleId}`);
}
