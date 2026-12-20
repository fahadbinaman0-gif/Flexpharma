"use server";

/**
 * Developer Panel username/password login (owner, 2026-12-19).
 *
 * - Credential (scrypt hash + salt) is read server-side only via the
 *   service-role RPC get_developer_login(); the hash never reaches a
 *   browser. Pre-migration (RPC missing) everything falls back to
 *   the existing Supabase platform-admin gate.
 * - A correct login sets an httpOnly signed session cookie (12h).
 *   The Supabase platform-admin session ALSO still opens the panel —
 *   that is the recovery path, so the owner can never lock himself
 *   out; setting/changing the password requires that session.
 * - Failed logins are throttled (5 per IP+username in 15 minutes)
 *   with a generic error, and success/failure are audit-logged.
 */
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath, updateTag } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { getSupabaseServiceRoleKey } from "@/lib/supabase/env";
import {
  DEVELOPER_SESSION_COOKIE,
  DEVELOPER_SESSION_HOURS,
  hashDeveloperPassword,
  signDeveloperSession,
  throttleBlocked,
  throttleRecordFail,
  verifyDeveloperPassword,
  type ThrottleState,
} from "@/lib/admin/developer-login";
import { getDeveloperCredential } from "@/lib/server/developer-session";
import { ADMIN_DATA_TAG } from "@/lib/server/platform-admin";
import { getCurrentUser } from "@/lib/server/membership";
import type { ActionResult } from "@/lib/server/auth-actions";

const throttle: ThrottleState = new Map();

async function auditEvent(action: string, username: string) {
  try {
    const admin = createAdminClient();
    await admin.rpc("log_developer_login_event", {
      p_action: action,
      p_username: username.slice(0, 80),
    });
  } catch {
    // Audit is best-effort; never block login on it.
  }
}

export async function developerLoginAction(
  formData: FormData,
): Promise<ActionResult> {
  const username = String(formData.get("username") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const headerStore = await headers();
  const ip =
    headerStore.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const key = `${ip}:${username.toLowerCase()}`;
  const generic = {
    ok: false as const,
    error: "Wrong username or password.",
  };
  if (throttleBlocked(throttle, key)) {
    return {
      ok: false,
      error: "Too many tries. Wait 15 minutes and try again.",
    };
  }
  const credential = await getDeveloperCredential();
  if (!credential) {
    return {
      ok: false,
      error:
        "Developer login is not set up yet. Sign in with your owner account first.",
    };
  }
  if (!verifyDeveloperPassword(credential, username, password)) {
    throttleRecordFail(throttle, key);
    await new Promise((resolve) => setTimeout(resolve, 600));
    await auditEvent("developer_login.failed", username);
    return generic;
  }
  throttle.delete(key);
  const token = signDeveloperSession(
    getSupabaseServiceRoleKey(),
    credential,
  );
  const store = await cookies();
  store.set(DEVELOPER_SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/admin",
    maxAge: DEVELOPER_SESSION_HOURS * 3600,
  });
  await auditEvent("developer_login.success", credential.username);
  redirect("/admin");
}

export async function developerLogoutAction(): Promise<void> {
  const store = await cookies();
  store.delete({ name: DEVELOPER_SESSION_COOKIE, path: "/admin" });
  redirect("/admin/login");
}

/** Set/change the developer login — Supabase platform admin ONLY. */
export async function setDeveloperLoginAction(
  formData: FormData,
): Promise<ActionResult> {
  const username = String(formData.get("username") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");
  if (username.length < 3 || username.length > 40) {
    return { ok: false, error: "Username must be 3–40 characters." };
  }
  if (password.length < 8) {
    return { ok: false, error: "Password must be at least 8 characters." };
  }
  if (password !== confirm) {
    return { ok: false, error: "Passwords do not match." };
  }
  const user = await getCurrentUser();
  if (!user) {
    return {
      ok: false,
      error:
        "Sign in with your owner account to set the developer login.",
    };
  }
  const supabase = await createClient();
  const credential = hashDeveloperPassword(username, password);
  const { error } = await supabase.rpc("set_developer_login", {
    p_value: credential,
  });
  if (error) {
    return {
      ok: false,
      error:
        "Could not save. Only the platform admin account can set this.",
    };
  }
  updateTag(ADMIN_DATA_TAG);
  revalidatePath("/admin/settings");
  return {
    ok: true,
    message: "Developer login saved. Use it at /admin/login.",
  };
}
