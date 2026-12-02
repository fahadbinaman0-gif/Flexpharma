"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import {
  getCurrentUser,
  requireMembership,
  requirePermission,
} from "@/lib/server/membership";
import type { ActionResult } from "@/lib/server/auth-actions";
import {
  accountNameSchema,
  pharmacyProfileSchema,
} from "@/lib/validation/settings";

/**
 * Settings actions — server only. Both are Owner-only through the
 * Settings page (settings.manage); the profile update is additionally
 * gated by the organizations_update_owner RLS policy (migration
 * 0001), and the name update by profiles_update_own. No subscription
 * guard here: changing the pharmacy's own name or the owner's display
 * name must never be blocked by a billing state. No delete: an
 * organization is closed (status), never deleted.
 */

export async function updatePharmacyProfileAction(
  formData: FormData,
): Promise<ActionResult> {
  try {
    await requirePermission("settings.manage");
    const { organization } = await requireMembership();
    const parsed = pharmacyProfileSchema.safeParse({
      pharmacyName: formData.get("pharmacyName"),
      phone: formData.get("phone"),
      address: formData.get("address"),
    });
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message };
    }
    const supabase = await createClient();
    const { error } = await supabase
      .from("organizations")
      .update({
        name: parsed.data.pharmacyName,
        phone: parsed.data.phone,
        address: parsed.data.address,
      })
      .eq("id", organization.id);
    if (error) return { ok: false, error: "Could not save the pharmacy profile." };
    revalidatePath("/settings");
    return { ok: true };
  } catch {
    return { ok: false, error: "Could not save the pharmacy profile." };
  }
}

export async function updateMyNameAction(
  formData: FormData,
): Promise<ActionResult> {
  try {
    await requirePermission("settings.manage");
    const user = await getCurrentUser();
    if (!user) return { ok: false, error: "You are not signed in." };
    const parsed = accountNameSchema.safeParse({
      fullName: formData.get("fullName"),
    });
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message };
    }
    const supabase = await createClient();
    const { error } = await supabase
      .from("profiles")
      .update({ full_name: parsed.data.fullName })
      .eq("id", user.id);
    if (error) return { ok: false, error: "Could not save your name." };
    revalidatePath("/settings");
    return { ok: true };
  } catch {
    return { ok: false, error: "Could not save your name." };
  }
}
