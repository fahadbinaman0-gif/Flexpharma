import { createClient } from "@/lib/supabase/server";
import { dueCustomerSchema } from "@/lib/validation/customers";
import { sameBdPhone } from "@/lib/customers";

/**
 * Due-customer save core (owner 2026-12-16, one-step sale
 * 2026-12-19): save (or reuse by phone) the Credit customer for a
 * POS due sale. Callers enforce permission + subscription first —
 * this helper only writes, inside the caller's organization, so
 * the counter sale and the offline sync can fold the customer
 * save into the same server request as the sale instead of a
 * separate round trip. Same phone already in this pharmacy →
 * that customer is reused (type set to Credit, address refreshed,
 * reactivated if needed) instead of a duplicate, so a retry
 * after a failed sale never creates anyone twice.
 */

export type DueCustomerResult =
  | {
      ok: true;
      customer: {
        id: string;
        name: string;
        phone: string | null;
        customerType: "credit";
      };
      /** True when an existing customer with this phone was reused. */
      reused: boolean;
    }
  | { ok: false; error: string };

function safeDbError(message: string | undefined, fallback: string): string {
  if (!message || message.length > 200) return fallback;
  return message;
}

/**
 * Before migration 0048 is applied the customer_type column does
 * not exist yet; saving must still work (the type simply is not
 * stored until the migration lands). Detect that one error and
 * retry without the column.
 */
function isMissingCustomerTypeColumn(message: string | undefined): boolean {
  return Boolean(message && message.includes("customer_type"));
}

export async function saveDueCustomer(
  organizationId: string,
  input: { name: string; phone: string; address: string },
): Promise<DueCustomerResult> {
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
    .eq("organization_id", organizationId)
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
      .eq("organization_id", organizationId);
    if (error && isMissingCustomerTypeColumn(error.message)) {
      ({ error } = await supabase
        .from("customers")
        .update(updateRow)
        .eq("id", existing.id)
        .eq("organization_id", organizationId));
    }
    if (error) {
      return {
        ok: false,
        error: safeDbError(error.message, "Could not save the customer."),
      };
    }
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
    organization_id: organizationId,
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
