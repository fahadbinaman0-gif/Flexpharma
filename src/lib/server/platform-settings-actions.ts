"use server";

import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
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
    return { ok: false, error: "Check the value — it is outside the allowed range." };
  }
  const supabase = await adminDb();
  const { error } = await supabase.rpc("update_platform_setting", {
    p_key: parsed.data.key,
    p_value: parsed.data.value,
  });
  if (error) {
    return {
      ok: false,
      error: safeDbError(error.message, "Could not update the setting."),
    };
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
