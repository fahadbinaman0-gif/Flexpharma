"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { requirePermission, getCurrentUser } from "@/lib/server/membership";
import { listStaff } from "@/lib/server/staff";
import { getMyPlan } from "@/lib/server/plan-limits";
import { PLANS } from "@/lib/subscriptions/plans";
import {
  inviteStaffSchema,
  joinStaffSchema,
} from "@/lib/validation/staff";
import {
  findInviteByToken,
  hashInviteToken,
  joinUrl,
  newInviteToken,
  sendInviteEmail,
} from "@/lib/server/staff-invites";
import {
  INVITE_DAILY_LIMIT,
  inviteExpiry,
  inviteLimitReached,
  inviteStatus,
  resendTooSoon,
} from "@/lib/staff-invites";
import type { ActionResult } from "@/lib/server/auth-actions";
import type { StaffInviteRow } from "@/lib/supabase/database.types";

/**
 * Staff invite actions (owner 2026-12-20). Owner side requires
 * staff.manage; join side presents the raw token (hash matched,
 * email enforced, single use, plan limit re-checked at accept).
 * Before migration 0054 the invite table is missing and every
 * action fails friendly — direct add-staff keeps working.
 */

export type InviteActionResult =
  | { ok: true; message?: string; joinLink?: string; emailSent?: boolean }
  | { ok: false; error: string };

const NOT_READY =
  "Invite system is not ready yet. Add the staff member directly below.";

async function pendingInviteCount(organizationId: string): Promise<number> {
  const admin = createAdminClient();
  const { data } = await admin
    .from("staff_invites")
    .select("accepted_at, revoked_at, expires_at")
    .eq("organization_id", organizationId);
  return (data ?? []).filter((r) => inviteStatus(r) === "pending").length;
}

async function limitError(organizationId: string): Promise<string | null> {
  const plan = await getMyPlan();
  const limits = PLANS[plan];
  if (limits.maxUsers === null) return null;
  const members = await listStaff();
  const counted = members.filter(
    (m) => m.status === "active" || m.status === "invited",
  ).length;
  const pending = await pendingInviteCount(organizationId);
  if (!inviteLimitReached(counted, pending, limits.maxUsers)) return null;
  return `Your ${limits.name} plan allows up to ${limits.maxUsers} staff accounts. Upgrade your plan to add more.`;
}

export async function inviteStaffAction(
  formData: FormData,
): Promise<InviteActionResult> {
  if (!isSupabaseConfigured()) return { ok: false, error: NOT_READY };
  const ctx = await requirePermission("staff.manage");
  const parsed = inviteStaffSchema.safeParse({
    email: formData.get("email"),
    role: formData.get("role"),
  });
  if (!parsed.success) {
    return { ok: false, error: "Enter a valid email address and role." };
  }
  if (parsed.data.email === (ctx.user.email ?? "").toLowerCase()) {
    return { ok: false, error: "That is your own email address." };
  }
  const members = await listStaff();
  if (members.some((m) => m.email.toLowerCase() === parsed.data.email)) {
    return { ok: false, error: "This person is already on your staff list." };
  }
  const limit = await limitError(ctx.organization.id).catch(() => NOT_READY);
  if (limit) return { ok: false, error: limit };

  const admin = createAdminClient();
  // Rate limit: invites created for this pharmacy in the last day.
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { count } = await admin
    .from("staff_invites")
    .select("id", { count: "exact", head: true })
    .eq("organization_id", ctx.organization.id)
    .gte("created_at", since);
  if ((count ?? 0) >= INVITE_DAILY_LIMIT) {
    return { ok: false, error: "Too many invites today. Try again tomorrow." };
  }
  // One pending invite per email: revoke the old one first.
  await admin
    .from("staff_invites")
    .update({ revoked_at: new Date().toISOString() })
    .eq("organization_id", ctx.organization.id)
    .eq("email", parsed.data.email)
    .is("accepted_at", null)
    .is("revoked_at", null);

  const token = newInviteToken();
  const { error } = await admin.from("staff_invites").insert({
    organization_id: ctx.organization.id,
    email: parsed.data.email,
    role: parsed.data.role,
    token_hash: hashInviteToken(token),
    invited_by: ctx.user.id,
    expires_at: inviteExpiry().toISOString(),
    last_sent_at: new Date().toISOString(),
  });
  if (error) return { ok: false, error: NOT_READY };

  const emailSent = await sendInviteEmail({
    to: parsed.data.email,
    pharmacyName: ctx.organization.name,
    role: parsed.data.role,
    token,
  });
  revalidatePath("/staff");
  return {
    ok: true,
    emailSent,
    joinLink: joinUrl(token),
    message: emailSent
      ? "Invite email sent."
      : "Invite created. Email could not be sent — share this link with them.",
  };
}

export async function resendInviteAction(
  inviteId: string,
): Promise<InviteActionResult> {
  if (!isSupabaseConfigured()) return { ok: false, error: NOT_READY };
  const ctx = await requirePermission("staff.manage");
  const admin = createAdminClient();
  const { data } = await admin
    .from("staff_invites")
    .select("*")
    .eq("id", inviteId)
    .eq("organization_id", ctx.organization.id)
    .maybeSingle();
  if (!data) return { ok: false, error: "Invite not found." };
  const invite = data as StaffInviteRow;
  if (inviteStatus(invite) === "accepted" || inviteStatus(invite) === "revoked") {
    return { ok: false, error: "This invite is no longer active." };
  }
  if (resendTooSoon(invite.last_sent_at)) {
    return { ok: false, error: "Just sent. Wait a few minutes before resending." };
  }
  // Fresh token each resend — old link stops working.
  const token = newInviteToken();
  const { error } = await admin
    .from("staff_invites")
    .update({
      token_hash: hashInviteToken(token),
      expires_at: inviteExpiry().toISOString(),
      last_sent_at: new Date().toISOString(),
    })
    .eq("id", invite.id);
  if (error) return { ok: false, error: NOT_READY };
  const emailSent = await sendInviteEmail({
    to: invite.email,
    pharmacyName: ctx.organization.name,
    role: invite.role,
    token,
  });
  revalidatePath("/staff");
  return {
    ok: true,
    emailSent,
    joinLink: joinUrl(token),
    message: emailSent
      ? "Invite email sent again."
      : "New link created. Email could not be sent — share this link with them.",
  };
}

export async function revokeInviteAction(
  inviteId: string,
): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return { ok: false, error: NOT_READY };
  const ctx = await requirePermission("staff.manage");
  const admin = createAdminClient();
  const { error } = await admin
    .from("staff_invites")
    .update({ revoked_at: new Date().toISOString() })
    .eq("id", inviteId)
    .eq("organization_id", ctx.organization.id)
    .is("accepted_at", null);
  if (error) return { ok: false, error: NOT_READY };
  revalidatePath("/staff");
  return { ok: true };
}

/** Create membership for an accepted invite; shared by both join paths. */
async function acceptInvite(
  invite: StaffInviteRow,
  userId: string,
): Promise<ActionResult> {
  const admin = createAdminClient();
  // Plan limit re-checked at accept (pending invites incl. this one
  // were counted at invite time; members may have grown since).
  const { data: sub } = await admin
    .from("subscriptions")
    .select("plan")
    .eq("organization_id", invite.organization_id)
    .maybeSingle();
  const plan = (sub?.plan as keyof typeof PLANS | undefined) ?? "starter";
  const limits = PLANS[plan] ?? PLANS.starter;
  if (limits.maxUsers !== null) {
    const { count } = await admin
      .from("memberships")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", invite.organization_id)
      .in("status", ["active", "invited"]);
    if ((count ?? 0) >= limits.maxUsers) {
      return {
        ok: false,
        error: "This pharmacy has reached its user limit. Ask the owner to upgrade the plan.",
      };
    }
  }
  const { data: existing } = await admin
    .from("memberships")
    .select("id, status")
    .eq("organization_id", invite.organization_id)
    .eq("user_id", userId)
    .maybeSingle();
  if (!existing) {
    const { error } = await admin.from("memberships").insert({
      organization_id: invite.organization_id,
      user_id: userId,
      role: invite.role,
      status: "active",
    });
    if (error) {
      return { ok: false, error: "Could not join this pharmacy. Try again." };
    }
  } else if (existing.status !== "active") {
    await admin
      .from("memberships")
      .update({ status: "active", role: invite.role })
      .eq("id", existing.id);
  }
  // Single use.
  await admin
    .from("staff_invites")
    .update({ accepted_at: new Date().toISOString() })
    .eq("id", invite.id)
    .is("accepted_at", null);
  return { ok: true };
}

async function loadPendingInvite(
  token: string,
): Promise<
  | { ok: false; error: string }
  | { ok: true; invite: StaffInviteRow & { pharmacyName: string } }
> {
  const invite = await findInviteByToken(token);
  if (!invite) return { ok: false, error: "This invite link is not valid." };
  const status = inviteStatus(invite);
  if (status === "accepted") return { ok: false, error: "This invite was already used. Log in instead." };
  if (status === "revoked") return { ok: false, error: "This invite was cancelled. Ask the owner for a new one." };
  if (status === "expired") return { ok: false, error: "This invite link has expired. Ask the owner to send it again." };
  return { ok: true, invite };
}

/** Join with name + password (new account, or existing account proof). */
export async function joinWithPasswordAction(
  token: string,
  formData: FormData,
): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return { ok: false, error: NOT_READY };
  const parsed = joinStaffSchema.safeParse({
    name: formData.get("name"),
    password: formData.get("password"),
  });
  if (!parsed.success) {
    return {
      ok: false,
      error: "Enter your name and a password of at least 8 characters with letters and numbers.",
    };
  }
  const loaded = await loadPendingInvite(token);
  if (!loaded.ok) return { ok: false, error: loaded.error };
  const invite = loaded.invite;

  const admin = createAdminClient();
  const { data: listed } = await admin.auth.admin.listUsers({
    page: 1,
    perPage: 1000,
  });
  const existing = listed?.users.find(
    (u) => u.email?.toLowerCase() === invite.email,
  );
  const supabase = await createClient();
  let userId: string;
  if (existing) {
    // Prove the account is theirs with its password; never reset it.
    const { data, error } = await supabase.auth.signInWithPassword({
      email: invite.email,
      password: parsed.data.password,
    });
    if (error || !data.user) {
      return {
        ok: false,
        error:
          "An account with this email already exists. Enter its password, or continue with Google.",
      };
    }
    userId = data.user.id;
  } else {
    const { data: created, error } = await admin.auth.admin.createUser({
      email: invite.email,
      password: parsed.data.password,
      email_confirm: true,
      user_metadata: { full_name: parsed.data.name },
    });
    if (error || !created.user) {
      return { ok: false, error: "Could not create your account. Try again." };
    }
    userId = created.user.id;
    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: invite.email,
      password: parsed.data.password,
    });
    if (signInError) {
      return { ok: false, error: "Account created. Please log in." };
    }
  }
  const accepted = await acceptInvite(invite, userId);
  if (!accepted.ok) return accepted;
  redirect("/dashboard");
}

/** Join while signed in (Google path): email must match the invite. */
export async function joinSignedInAction(token: string): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return { ok: false, error: NOT_READY };
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Please sign in first." };
  const loaded = await loadPendingInvite(token);
  if (!loaded.ok) return { ok: false, error: loaded.error };
  if ((user.email ?? "").toLowerCase() !== loaded.invite.email) {
    return {
      ok: false,
      error: `This invite is for ${loaded.invite.email}. Sign in with that email.`,
    };
  }
  const accepted = await acceptInvite(loaded.invite, user.id);
  if (!accepted.ok) return accepted;
  redirect("/dashboard");
}
