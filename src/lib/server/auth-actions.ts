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

/**
 * Auth Server Actions (Phase 2). All auth goes through Supabase Auth on
 * the server; the browser never receives a session it can forge and
 * never decides which organization the user belongs to.
 *
 * Every action returns { ok: true } or { ok: false, error: <safe message> }
 * — Supabase internals are never leaked to the screen.
 * Redirects happen via redirect() (Next.js convention) after success.
 */

export type ActionResult =
  | { ok: true; message?: string }
  | { ok: false; error: string };

function notConfigured(): ActionResult {
  return {
    ok: false,
    error:
      "Supabase is not configured yet. Ask the administrator to set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.",
  };
}

function safeAuthError(message: string | undefined, fallback: string): string {
  // Supabase messages are user-facing by design for auth, but keep them
  // short and never include stack traces or internals.
  if (!message) return fallback;
  if (message.length > 200) return fallback;
  return message;
}

export async function signInAction(formData: FormData): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return notConfigured();
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) {
    return { ok: false, error: "Enter a valid email address and password." };
  }
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    return {
      ok: false,
      error: safeAuthError(error.message, "Could not log you in. Check your email and password."),
    };
  }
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
    return { ok: false, error: "Check the form — some details are missing or invalid." };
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
    return {
      ok: false,
      error: safeAuthError(error.message, "Could not create your account. Try again."),
    };
  }
  // If email confirmation is ON, there is no session yet: the user must
  // confirm their email first. If it is OFF, a session exists already.
  if (!data.session) {
    return {
      ok: true,
      message:
        "Account created. Check your email for a confirmation link, then log in.",
    };
  }
  redirect("/create-pharmacy");
}

export async function signOutAction(): Promise<void> {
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
    return { ok: false, error: "Enter a valid email address." };
  }
  const supabase = await createClient();
  const appUrl =
    process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${appUrl.replace(/\/$/, "")}/auth/callback?next=/reset-password`,
  });
  if (error) {
    return {
      ok: false,
      error: safeAuthError(error.message, "Could not send the reset email. Try again."),
    };
  }
  // Always say the same thing: never reveal whether an email is registered.
  return {
    ok: true,
    message: "If an account exists for that email, a password reset link is on its way.",
  };
}

export async function updatePasswordAction(
  formData: FormData,
): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return notConfigured();
  const password = String(formData.get("password") ?? "");
  const confirmPassword = String(formData.get("confirmPassword") ?? "");
  if (password.length < 8) {
    return { ok: false, error: "Password must be at least 8 characters long." };
  }
  if (password !== confirmPassword) {
    return { ok: false, error: "Passwords do not match." };
  }
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    return {
      ok: false,
      error: safeAuthError(error.message, "Could not update your password. The reset link may have expired — request a new one."),
    };
  }
  redirect("/dashboard");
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
    return { ok: false, error: "Check the form — some details are missing or invalid." };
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
    return {
      ok: false,
      error: safeAuthError(
        error.message,
        "Could not create your pharmacy. Try again.",
      ),
    };
  }
  redirect("/dashboard");
}
