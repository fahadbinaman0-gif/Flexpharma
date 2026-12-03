"use server";

import { revalidatePath } from "next/cache";
import { redirectWithToast } from "@/lib/server/redirect-with-toast";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import {
  createStaffSchema,
  resetStaffPasswordSchema,
  staffStatusSchema,
} from "@/lib/validation/staff";
import { checkUserLimit, listStaff } from "@/lib/server/staff";
import { requirePermission } from "@/lib/server/membership";
import type { ActionResult } from "@/lib/server/auth-actions";

/**
 * Phase 11 Server Actions: owner-created staff (redesigned 2026-12-01).
 *
 * There is NO invite system: the Owner creates the staff account, sets
 * the password, and tells it to the staff member, who logs in with
 * that email + password. No invite email is sent.
 *
 * Creating the account goes through the service-role (admin) client
 * because only it can create an auth user with a chosen password
 * (email_confirm: true, so no confirmation email is sent and the
 * account works at once). The membership itself is created by the
 * add_staff_member RPC, which gates on the caller being the Owner and
 * enforces the plan's user limit atomically. The browser never decides
 * organization_id, role, or whether the limit is reached. The password
 * is never stored in the app's database — only in Supabase Auth,
 * hashed, like every other account.
 *
 * If the email already has an account, the password is reset to the one
 * the Owner just chose (admin update) and only the membership is added.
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

export async function createStaffAction(
  formData: FormData,
): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return notConfigured();
  const ctx = await requirePermission("staff.manage");
  const parsed = createStaffSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
    role: formData.get("role"),
    password: formData.get("password"),
  });
  if (!parsed.success) {
    return {
      ok: false,
      error:
        "Check the form — enter a name, a valid email, a role, and a password of at least 8 characters with letters and numbers.",
    };
  }
  if (parsed.data.email === (ctx.user.email ?? "").toLowerCase()) {
    return { ok: false, error: "That is your own email address." };
  }
  // Friendly pre-check (the add_staff_member RPC enforces the same limit).
  const limitError = await checkUserLimit();
  if (limitError) return { ok: false, error: limitError };

  const admin = createAdminClient();
  // Look the email up first: createUser errors when the account exists.
  const { data: listed } = await admin.auth.admin.listUsers({
    page: 1,
    perPage: 1000,
  });
  const existing = listed?.users.find(
    (u) => u.email?.toLowerCase() === parsed.data.email,
  );
  let userId: string | null = existing?.id ?? null;
  if (existing) {
    // The account exists: set the password the Owner chose + the name.
    const { error: updateError } = await admin.auth.admin.updateUserById(
      existing.id,
      {
        password: parsed.data.password,
        user_metadata: { full_name: parsed.data.name },
      },
    );
    if (updateError) {
      return {
        ok: false,
        error: safeDbError(
          updateError.message,
          "Could not set the password for this account.",
        ),
      };
    }
  } else {
    const { data: created, error: createError } =
      await admin.auth.admin.createUser({
        email: parsed.data.email,
        password: parsed.data.password,
        email_confirm: true,
        user_metadata: { full_name: parsed.data.name },
      });
    if (createError || !created.user) {
      return {
        ok: false,
        error: safeDbError(
          createError?.message,
          "Could not create this staff account. Check the email address.",
        ),
      };
    }
    userId = created.user.id;
  }
  if (!userId) {
    return {
      ok: false,
      error: "Could not create this staff account. Check the email address.",
    };
  }

  const supabase = await createClient();
  const { error: memberError } = await supabase.rpc("add_staff_member", {
    p_organization_id: ctx.organization.id,
    p_user_id: userId,
    p_role: parsed.data.role,
  });
  if (memberError) {
    return {
      ok: false,
      error: safeDbError(memberError.message, "Could not add this person."),
    };
  }
  revalidatePath("/staff");
  redirectWithToast("/staff");
}

/**
 * Reset one staff member's password. Owner only (staff.manage).
 *
 * When a staff member forgets their password the Owner sets a new
 * one here and tells it to them — the app never sends it. The
 * password is set through the service-role admin client (the same
 * updateUserById call the create flow uses for an existing account),
 * so no membership row changes and the staff member keeps their
 * role and access. The Owner can never reset their own password
 * this way (that is what the "Forgot password" email is for), and
 * the Owner row has no reset button at all.
 */
export async function resetStaffPasswordAction(
  formData: FormData,
): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return notConfigured();
  const ctx = await requirePermission("staff.manage");
  const parsed = resetStaffPasswordSchema.safeParse({
    userId: formData.get("userId"),
    password: formData.get("password"),
  });
  if (!parsed.success) {
    return {
      ok: false,
      error:
        "Check the password — at least 8 characters with letters and numbers.",
    };
  }
  if (parsed.data.userId === ctx.user.id) {
    return {
      ok: false,
      error: "You cannot reset your own password here. Use 'Forgot password' on the login page.",
    };
  }
  const members = await listStaff();
  const member = members.find((m) => m.userId === parsed.data.userId);
  if (!member) {
    return { ok: false, error: "That person is not on your staff list." };
  }
  if (member.role === "owner") {
    return {
      ok: false,
      error: "The pharmacy owner's password cannot be reset here.",
    };
  }
  const admin = createAdminClient();
  const { error } = await admin.auth.admin.updateUserById(
    parsed.data.userId,
    { password: parsed.data.password },
  );
  if (error) {
    return {
      ok: false,
      error: safeDbError(error.message, "Could not reset this password."),
    };
  }
  return { ok: true };
}

/**
 * Deactivate (or reactivate) a staff member. Never your own membership,
 * never the pharmacy Owner. Memberships are disabled, never deleted.
 */
export async function setStaffStatusAction(
  userId: string,
  status: "active" | "disabled",
): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return notConfigured();
  const ctx = await requirePermission("staff.manage");
  const parsed = staffStatusSchema.safeParse(status);
  if (!parsed.success) {
    return { ok: false, error: "Invalid status." };
  }
  if (userId === ctx.user.id) {
    return { ok: false, error: "You cannot change your own status." };
  }
  const members = await listStaff();
  const member = members.find((m) => m.userId === userId);
  if (!member) {
    return { ok: false, error: "That person is not on your staff list." };
  }
  if (member.role === "owner") {
    return {
      ok: false,
      error: "The pharmacy owner cannot be deactivated.",
    };
  }
  const supabase = await createClient();
  const { error } = await supabase
    .from("memberships")
    .update({ status: parsed.data })
    .eq("id", member.membershipId);
  if (error) {
    return {
      ok: false,
      error: safeDbError(error.message, "Could not change the status."),
    };
  }
  revalidatePath("/staff");
  return { ok: true };
}

/**
 * Form-action wrapper: a form's `action` prop must be a direct Server
 * Action reference returning void. Inline `action={async () => {...}}`
 * wrappers are not recognised as Server Actions in this Next.js version
 * and the whole page 500s ("Functions cannot be passed directly to
 * Client Components", digest 1929004280, seen live on /medicines
 * 2026-11-29). See tests/unit/form-actions.test.ts.
 */
export async function setStaffStatusFormAction(
  userId: string,
  status: "active" | "disabled",
): Promise<void> {
  await setStaffStatusAction(userId, status);
}
