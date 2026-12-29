"use server";

import { revalidatePath, updateTag } from "next/cache";
import { fail, mapDbError } from "@/lib/server/error-mapping";
import { redirect } from "next/navigation";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import {
  ADMIN_DATA_TAG,
  adminDb,
  requirePlatformAdmin,
} from "@/lib/server/platform-admin";
import { platformSettingSchema } from "@/lib/validation/platform-settings";
import type { ActionResult } from "@/lib/server/auth-actions";

/**
 * Step 5 Server Action: update one platform setting (admin only).
 * The range check runs twice — Zod here and the database RPC — so a
 * bad value is refused even if the form is bypassed. The change is
 * written to the audit log inside the RPC.
 */

async function notConfigured(): Promise<ActionResult> {
  return fail("notConfigured");
}


export async function updatePlatformSettingAction(
  formData: FormData,
): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return notConfigured();
  await requirePlatformAdmin();
  const parsed = platformSettingSchema.safeParse({
    key: formData.get("key"),
    value: formData.get("value"),
  });
  if (!parsed.success) {
    return fail("settingValueOutOfRange");
  }
  const supabase = await adminDb();
  const { error } = await supabase.rpc("update_platform_setting", {
    p_key: parsed.data.key,
    p_value: parsed.data.value,
  });
  if (error) {
    return fail(mapDbError(error, "platformSettingFailed"));
  }
  // A plan-price edit must show everywhere at once (owner
  // 2026-12-19): landing, pricing, subscription page, admin.
  updateTag(ADMIN_DATA_TAG);
  revalidatePath("/admin/settings");
  revalidatePath("/admin");
  revalidatePath("/");
  revalidatePath("/pricing");
  revalidatePath("/settings/subscription");
  redirect("/admin/settings");
}
