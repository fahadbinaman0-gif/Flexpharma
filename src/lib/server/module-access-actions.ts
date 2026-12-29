"use server";

import { revalidatePath } from "next/cache";
import { fail, mapDbError } from "@/lib/server/error-mapping";
import { createClient } from "@/lib/supabase/server";
import {
  AuthError,
  requireMembership,
  requirePermission,
} from "@/lib/server/membership";
import type { ActionResult } from "@/lib/server/auth-actions";
import { TOGGLEABLE_MODULES } from "@/lib/modules";
import type { AppRole } from "@/lib/supabase/database.types";

/**
 * Module access actions — Owner only (staff.manage). The form sends
 * one checkbox per role+module; an unchecked box sends nothing, so a
 * missing key means OFF. Every toggle is upserted explicitly, so the
 * saved state is always complete — no stale rows from an earlier save
 * can survive. No subscription guard: access control must never be
 * blocked by a billing state.
 */

const ROLES: AppRole[] = ["manager", "staff"];

export async function saveModuleAccessAction(
  formData: FormData,
): Promise<ActionResult> {
  try {
    await requirePermission("staff.manage");
    const { organization } = await requireMembership();
    const supabase = await createClient();
    const rows = ROLES.flatMap((role) =>
      TOGGLEABLE_MODULES.map((module) => ({
        organization_id: organization.id,
        role,
        module,
        enabled: formData.get(`${role}.${module}`) === "on",
      })),
    );
    const { data, error } = await supabase
      .from("organization_module_access")
      .upsert(rows, { onConflict: "organization_id,role,module" })
      .select("id");
    if (error || !data || data.length !== rows.length) {
      return fail(mapDbError(error, "moduleAccessSaveFailed"));
    }
    revalidatePath("/staff");
    return { ok: true };
  } catch (error) {
    return fail(
      error instanceof AuthError ? error.errorCode : "moduleAccessSaveFailed",
    );
  }
}
