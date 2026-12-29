"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { loginSchema, registerSchema } from "@/lib/validation/auth";
import { createPharmacySchema } from "@/lib/validation/onboarding";
import {
  getActiveMembershipForUser,
  requireUser,
} from "@/lib/server/membership";
import {
  fail,
  mapAuthError,
  mapDbError,
  type ErrorCode,
} from "@/lib/server/error-mapping";
import { getServerDictionary } from "@/lib/i18n/server";

/**
 * Auth Server Actions (Phase 2). All auth goes through Supabase Auth on
 * the server; the browser never receives a session it can forge and
 * never decides which organization the user belongs to.
 *
 * Every action returns { ok: true } or
 * { ok: false, error: <localized message>, errorCode: <stable code> }
 * — Supabase internals are never leaked to the screen, and Bangla
 * mode shows Bangla (Area C5, see lib/server/error-mapping).
 * Redirects happen via redirect() (Next.js convention) after success.
 */

export type ActionResult =
  | { ok: true; message?: string }
  | {
      ok: false;
      error: string;
      /** Stable errors.* code; `error` is already localized. */
      errorCode?: ErrorCode;
      /** The error is a plan limit: render "Upgrade your plan" as
       * a link to the subscription (upgrade) page. */
      upgradeLink?: boolean;
    };

async function notConfigured(): Promise<ActionResult> {
  return fail("notConfigured");
}

export async function signInAction(formData: FormData): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return notConfigured();
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) {
    return fail("validEmailPassword");
  }
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
return fail(mapAuthError(error, "loginFailed"));
  }
  // An invited staff member logs in directly (not through the invite
  // link): activate their 'invited' membership now, so the membership
  // check below sees them. Best effort — a failure here just leaves
  // the membership 'invited' and the redirect below still applies.
  await supabase.rpc("activate_invited_membership");
  const membership = await getActiveMembershipForUser();
  if (!membership) redirect("/create-pharmacy");
  redirect("/dashboard");
}

export async function signUpAction(formData: FormData): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return notConfigured();
  const parsed = registerSchema.safeParse({
    fullName: formData.get("fullName"),
    pharmacyName: formData.get("pharmacyName"),
    phone: formData.get("phone"),
    email: formData.get("email"),
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
  });
  if (!parsed.success) {
    return fail("checkForm");
  }
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: {
        full_name: parsed.data.fullName,
        phone: parsed.data.phone,
        // Prefill for the onboarding step; the pharmacy itself is only
        // created in createPharmacyAction, never here.
        pharmacy_name: parsed.data.pharmacyName,
      },
    },
  });
  if (error) {
return fail(mapAuthError(error, "accountCreateFailed"));
  }
  // If email confirmation is ON, there is no session yet: the user must
  // confirm their email first. If it is OFF, a session exists already.
  if (!data.session) {
    const t = await getServerDictionary();
    return { ok: true, message: t.auth.accountCreatedConfirm };
  }
  redirect("/create-pharmacy");
}

export async function signOutAction(): Promise<void> {
  const { cookies } = await import("next/headers");
  (await cookies()).delete({
    name: "flexpharma-developer-session",
    path: "/admin",
  });
  if (isSupabaseConfigured()) {
    const supabase = await createClient();
    await supabase.auth.signOut();
  }
  redirect("/login");
}

export async function requestPasswordResetAction(
  formData: FormData,
): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return notConfigured();
  const email = String(formData.get("email") ?? "").trim();
  if (!email.includes("@")) {
    return fail("validEmail");
  }
  const supabase = await createClient();
  const appUrl =
    process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${appUrl.replace(/\/$/, "")}/auth/callback?next=/reset-password`,
  });
  if (error) {
return fail(mapAuthError(error, "passwordResetEmailFailed"));
  }
  // Always say the same thing: never reveal whether an email is registered.
  const t = await getServerDictionary();
  return { ok: true, message: t.auth.resetLinkSent };
}

export async function updatePasswordAction(
  formData: FormData,
): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return notConfigured();
  const password = String(formData.get("password") ?? "");
  const confirmPassword = String(formData.get("confirmPassword") ?? "");
  if (password.length < 8) {
    return fail("passwordTooShort");
  }
  if (password !== confirmPassword) {
    return fail("passwordsDoNotMatch");
  }
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
return fail(mapAuthError(error, "passwordUpdateFailed"));
  }
  redirect("/dashboard");
}

/**
 * Change password from Settings — the signed-in user proves the
 * current password first, so a stolen session alone cannot lock the
 * owner out of their own account. No redirect: the user stays on
 * Settings and sees the confirmation there.
 */
export async function changePasswordAction(
  formData: FormData,
): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return notConfigured();
  const currentPassword = String(formData.get("currentPassword") ?? "");
  const password = String(formData.get("password") ?? "");
  const confirmPassword = String(formData.get("confirmPassword") ?? "");
  if (currentPassword.length === 0) {
    return fail("currentPasswordRequired");
  }
  if (password.length < 8) {
    return fail("passwordTooShort");
  }
  if (password !== confirmPassword) {
    return fail("passwordsDoNotMatch");
  }
  if (password === currentPassword) {
return fail("newPasswordSame");
  }
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.email) {
    return fail("signedInRequired");
  }
  const { error: signInError } = await supabase.auth.signInWithPassword({
    email: user.email,
    password: currentPassword,
  });
  if (signInError) {
    return fail("currentPasswordIncorrect");
  }
  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
return fail(mapAuthError(error, "passwordUpdateFailed"));
  }
  const t = await getServerDictionary();
  return { ok: true, message: t.auth.passwordUpdated };
}

/**
 * Pharmacy onboarding. Creates organization + default branch + Owner
 * membership in ONE database transaction via the create_pharmacy RPC
 * (see supabase/migrations/0001_phase2_tenancy.sql).
 *
 * Idempotency / duplicate protection:
 *  - If the user already has an active membership, no new pharmacy is
 *    created — they are sent to the dashboard instead.
 *  - The memberships table has UNIQUE(organization_id, user_id), so
 *    even a retried request can never create a duplicate membership.
 */
export async function createPharmacyAction(
  formData: FormData,
): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return notConfigured();
  const user = await requireUser().catch(() => null);
  if (!user) redirect("/login");

  const existing = await getActiveMembershipForUser();
  if (existing) redirect("/dashboard");

  const parsed = createPharmacySchema.safeParse({
    pharmacyName: formData.get("pharmacyName"),
    phone: formData.get("phone"),
    address: formData.get("address"),
    branchName: formData.get("branchName"),
    branchAddress: formData.get("branchAddress") || undefined,
  });
  if (!parsed.success) {
    return fail("checkForm");
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("create_pharmacy", {
    p_name: parsed.data.pharmacyName,
    p_phone: parsed.data.phone,
    p_address: parsed.data.address,
    p_branch_name: parsed.data.branchName,
    p_branch_address: parsed.data.branchAddress ?? null,
  });
  if (error) {
return fail(mapDbError(error, "pharmacyCreateFailed"));
  }
  redirect("/dashboard");
}
