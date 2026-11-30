"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { requireMembership, requirePermission } from "@/lib/server/membership";
import { requirePlatformAdmin } from "@/lib/server/platform-admin";
import type { ActionResult } from "@/lib/server/auth-actions";

/**
 * Step 4 Server Actions: submit a manual subscription payment (the
 * pharmacy Owner) and verify / reject one (platform admin only).
 * Amounts are validated with Zod and stored as NUMERIC; the 30-day
 * activation happens inside the database RPC, never in the browser.
 */

const subscriptionPaymentSchema = z.object({
  plan: z.enum(["starter", "standard", "professional", "business"]),
  amount: z
    .union([z.string(), z.number()])
    .transform((value) => (typeof value === "number" ? value : Number(value)))
    .refine((value) => Number.isFinite(value) && value > 0, {
      message: "Enter an amount more than zero",
    })
    .refine((value) => Math.round(value * 100) === value * 100, {
      message: "Use at most 2 decimal places",
    }),
  method: z.enum(["bkash", "nagad", "bank", "other"]),
  trxId: z.string().trim().min(1, "Enter the transaction ID").max(100),
  note: z
    .string()
    .trim()
    .max(500)
    .transform((value) => (value === "" ? null : value))
    .nullable()
    .optional(),
});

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

export async function submitSubscriptionPaymentAction(
  formData: FormData,
): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return notConfigured();
  await requirePermission("settings.manage");
  const { organization } = await requireMembership();
  const parsed = subscriptionPaymentSchema.safeParse({
    plan: formData.get("plan"),
    amount: formData.get("amount"),
    method: formData.get("method"),
    trxId: formData.get("trxId"),
    note: formData.get("note"),
  });
  if (!parsed.success) {
    return { ok: false, error: "Check the form — some details are missing or invalid." };
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_subscription_payment", {
    p_organization_id: organization.id,
    p_plan: parsed.data.plan,
    p_amount: parsed.data.amount,
    p_method: parsed.data.method,
    p_trx_id: parsed.data.trxId,
    p_note: parsed.data.note ?? null,
  });
  if (error) {
    return {
      ok: false,
      error: safeDbError(error.message, "Could not submit the payment."),
    };
  }
  revalidatePath("/settings");
  redirect("/settings");
}

export async function verifySubscriptionPaymentAction(
  paymentId: string,
  approve: boolean,
): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return notConfigured();
  await requirePlatformAdmin();
  const supabase = await createClient();
  const { error } = await supabase.rpc("verify_subscription_payment", {
    p_payment_id: paymentId,
    p_approve: approve,
  });
  if (error) {
    return {
      ok: false,
      error: safeDbError(error.message, "Could not update the payment."),
    };
  }
  revalidatePath("/admin/subscriptions");
  redirect("/admin/subscriptions");
}

/**
 * Form-action wrapper (see inventory-actions.ts): a form's `action`
 * prop must be a direct Server Action reference returning void — inline
 * `action={async () => {...}}` wrappers 500 the page in this Next.js
 * version (digest 1929004280, seen live on /medicines 2026-11-29).
 */
export async function verifySubscriptionPaymentFormAction(
  paymentId: string,
  approve: boolean,
): Promise<void> {
  await verifySubscriptionPaymentAction(paymentId, approve);
}
