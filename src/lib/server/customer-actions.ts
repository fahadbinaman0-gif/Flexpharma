"use server";

import { revalidatePath } from "next/cache";
import { redirectWithToast } from "@/lib/server/redirect-with-toast";
import { randomUUID } from "node:crypto";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import {
  customerSchema,
  dueCustomerSchema,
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
import { customerTypeOf, sameBdPhone, type CustomerType } from "@/lib/customers";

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

/**
 * Before migration 0048 is applied the customer_type column does not
 * exist yet; saving must still work (the type simply is not stored
 * until the migration lands). Detect that one error and retry
 * without the column.
 */
function isMissingCustomerTypeColumn(message: string | undefined): boolean {
  return Boolean(message && message.includes("customer_type"));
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
    customerType: formData.get("customerType") ?? "regular",
  });
  if (!parsed.success) {
    return { ok: false, error: "Check the form — some details are missing or invalid." };
  }
  const supabase = await createClient();
  const insertRow = {
    organization_id: ctx.organization.id,
    name: parsed.data.name,
    phone: parsed.data.phone ?? null,
    address: parsed.data.address ?? null,
    notes: parsed.data.notes ?? null,
  };
  let { data, error } = await supabase
    .from("customers")
    .insert({ ...insertRow, customer_type: parsed.data.customerType })
    .select("id")
    .single();
  if (error && isMissingCustomerTypeColumn(error.message)) {
    ({ data, error } = await supabase
      .from("customers")
      .insert(insertRow)
      .select("id")
      .single());
  }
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
    customerType: formData.get("customerType") ?? "regular",
  });
  if (!parsed.success) {
    return { ok: false, error: "Check the form — some details are missing or invalid." };
  }
  const supabase = await createClient();
  const updateRow = {
    name: parsed.data.name,
    phone: parsed.data.phone ?? null,
    address: parsed.data.address ?? null,
    notes: parsed.data.notes ?? null,
  };
  let { error } = await supabase
    .from("customers")
    .update({ ...updateRow, customer_type: parsed.data.customerType })
    .eq("id", customerId)
    .eq("organization_id", ctx.organization.id);
  if (error && isMissingCustomerTypeColumn(error.message)) {
    ({ error } = await supabase
      .from("customers")
      .update(updateRow)
      .eq("id", customerId)
      .eq("organization_id", ctx.organization.id));
  }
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
export type PickedCustomerRow = Pick<CustomerRow, "id" | "name" | "phone"> & {
  customerType: CustomerType;
};

export async function searchCustomersAction(
  term: string,
): Promise<PickedCustomerRow[]> {
  if (!isSupabaseConfigured()) return [];
  await requireMembership();
  const rows = await searchCustomers(term);
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    phone: row.phone,
    customerType: customerTypeOf(row),
  }));
}

/**
 * Full customer list for the offline snapshot (Phase 2, 2026-12-06).
 * The POS screen refreshes it while online and stores it in
 * IndexedDB, so the picker still finds customers offline. Plain
 * rows, no redirect — same shape as the picker search returns.
 */
export async function getOfflineCustomersAction(): Promise<
  PickedCustomerRow[]
> {
  if (!isSupabaseConfigured()) return [];
  await requireMembership();
  const rows = await listCustomers();
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    phone: row.phone,
    customerType: customerTypeOf(row),
  }));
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

export type DueCustomerResult =
  | {
      ok: true;
      customer: PickedCustomerRow;
      /** True when an existing customer with this phone was reused. */
      reused: boolean;
    }
  | { ok: false; error: string };

/**
 * POS Due sale with a new customer (owner, 2026-12-16): the counter
 * types name + phone + address under the Due selector and the
 * customer is saved as Credit when the sale completes. Same phone
 * already in this pharmacy → that customer is reused (type set to
 * Credit, address refreshed, reactivated if needed) instead of a
 * duplicate. Permission and RLS are the same as creating a customer
 * from the Customers page (customers.manage, owner/manager insert
 * policy); organization always comes from the membership.
 */
export async function createOrReuseDueCustomerAction(input: {
  name: string;
  phone: string;
  address: string;
}): Promise<DueCustomerResult> {
  if (!isSupabaseConfigured()) {
    return {
      ok: false,
      error:
        "Supabase is not configured yet. Ask the administrator to set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.",
    };
  }
  let ctx;
  try {
    ctx = await requirePermission("customers.manage");
    await requireUsableSubscription();
  } catch {
    return {
      ok: false,
      error:
        "You cannot add a new due customer — ask the owner, or pick an existing customer.",
    };
  }
  const parsed = dueCustomerSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Due sale needs the customer name, a valid phone and address.",
    };
  }
  const supabase = await createClient();
  // Phone is free text in the table, so match on the last 9 digits
  // loosely, then confirm with sameBdPhone in code.
  const digits = parsed.data.phone.replace(/\D/g, "");
  const tail = digits.slice(-9);
  const { data: candidates } = await supabase
    .from("customers")
    .select("*")
    .eq("organization_id", ctx.organization.id)
    .ilike("phone", `%${tail}%`)
    .limit(25);
  const existing = (candidates ?? []).find((row) =>
    sameBdPhone(row.phone, parsed.data.phone),
  );
  if (existing) {
    const updateRow = {
      address: parsed.data.address,
      is_active: true,
    };
    let { error } = await supabase
      .from("customers")
      .update({ ...updateRow, customer_type: "credit" })
      .eq("id", existing.id)
      .eq("organization_id", ctx.organization.id);
    if (error && isMissingCustomerTypeColumn(error.message)) {
      ({ error } = await supabase
        .from("customers")
        .update(updateRow)
        .eq("id", existing.id)
        .eq("organization_id", ctx.organization.id));
    }
    if (error) {
      return {
        ok: false,
        error: safeDbError(error.message, "Could not save the customer."),
      };
    }
    revalidatePath("/customers");
    return {
      ok: true,
      reused: true,
      customer: {
        id: existing.id,
        name: existing.name,
        phone: existing.phone,
        customerType: "credit",
      },
    };
  }
  const insertRow = {
    organization_id: ctx.organization.id,
    name: parsed.data.name,
    phone: parsed.data.phone,
    address: parsed.data.address,
    notes: null,
  };
  let { data, error } = await supabase
    .from("customers")
    .insert({ ...insertRow, customer_type: "credit" })
    .select("id, name, phone")
    .single();
  if (error && isMissingCustomerTypeColumn(error.message)) {
    ({ data, error } = await supabase
      .from("customers")
      .insert(insertRow)
      .select("id, name, phone")
      .single());
  }
  if (error || !data) {
    return {
      ok: false,
      error: safeDbError(error?.message, "Could not save the customer."),
    };
  }
  revalidatePath("/customers");
  return {
    ok: true,
    reused: false,
    customer: {
      id: data.id,
      name: data.name,
      phone: data.phone,
      customerType: "credit",
    },
  };
}
