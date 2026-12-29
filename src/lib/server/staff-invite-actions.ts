"use server";

import { redirect } from "next/navigation";
import {
  fail,
  planLimitMax,
  type ErrorCode,
} from "@/lib/server/error-mapping";
import { getServerDictionary } from "@/lib/i18n/server";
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
  | { ok: false; error: string; errorCode?: ErrorCode };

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
  if (!isSupabaseConfigured()) return fail("inviteNotReady");
  const ctx = await requirePermission("staff.manage");
  const parsed = inviteStaffSchema.safeParse({
    email: formData.get("email"),
    role: formData.get("role"),
  });
  if (!parsed.success) {
    return fail("inviteEmailRoleInvalid");
  }
  if (parsed.data.email === (ctx.user.email ?? "").toLowerCase()) {
    return fail("ownEmail");
  }
  const members = await listStaff();
  if (members.some((m) => m.email.toLowerCase() === parsed.data.email)) {
    return fail("alreadyOnStaff");
  }
  const limit = await limitError(ctx.organization.id).catch(() => "not-ready");
  if (limit === "not-ready") return fail("inviteNotReady");
  if (limit) {
    const max = planLimitMax(limit);
    return max === undefined
      ? fail("planLimit", { upgradeLink: true })
      : fail("planLimitUsers", { params: { max }, upgradeLink: true });
  }

  const admin = createAdminClient();
  // Rate limit: invites created for this pharmacy in the last day.
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { count } = await admin
    .from("staff_invites")
    .select("id", { count: "exact", head: true })
    .eq("organization_id", ctx.organization.id)
    .gte("created_at", since);
  if ((count ?? 0) >= INVITE_DAILY_LIMIT) {
    return fail("tooManyInvites");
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
  if (error) return fail("inviteNotReady");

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
      ? (await getServerDictionary()).staff.inviteSent
      : (await getServerDictionary()).staff.inviteCreatedNoEmail,
  };
}

export async function resendInviteAction(
  inviteId: string,
): Promise<InviteActionResult> {
  if (!isSupabaseConfigured()) return fail("inviteNotReady");
  const ctx = await requirePermission("staff.manage");
  const admin = createAdminClient();
  const { data } = await admin
    .from("staff_invites")
    .select("*")
    .eq("id", inviteId)
    .eq("organization_id", ctx.organization.id)
    .maybeSingle();
  if (!data) return fail("inviteNotFound");
  const invite = data as StaffInviteRow;
  if (inviteStatus(invite) === "accepted" || inviteStatus(invite) === "revoked") {
    return fail("inviteInactive");
  }
  if (resendTooSoon(invite.last_sent_at)) {
    return fail("inviteResendTooSoon");
  }
  // Fresh token each resend — old link stops working.
  const token = newInviteToken();
  const { data: resentRows, error } = await admin
    .from("staff_invites")
    .update({
      token_hash: hashInviteToken(token),
      expires_at: inviteExpiry().toISOString(),
      last_sent_at: new Date().toISOString(),
    })
    .eq("id", invite.id)
    .select("id");
  if (error || !resentRows || resentRows.length === 0) {
    return fail("inviteNotReady");
  }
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
      ? (await getServerDictionary()).staff.inviteResent
      : (await getServerDictionary()).staff.inviteNewLinkNoEmail,
  };
}

export async function revokeInviteAction(
  inviteId: string,
): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return fail("inviteNotReady");
  const ctx = await requirePermission("staff.manage");
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("staff_invites")
    .update({ revoked_at: new Date().toISOString() })
    .eq("id", inviteId)
    .eq("organization_id", ctx.organization.id)
    .is("accepted_at", null)
    .is("revoked_at", null)
    .select("id");
  if (error) return fail("inviteNotReady");
  if (!data || data.length === 0) return fail("inviteInactive");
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
      return fail("userLimitReached");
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
      return fail("joinFailed");
    }
  } else if (existing.status !== "active") {
    const { data: memberRows, error: memberError } = await admin
      .from("memberships")
      .update({ status: "active", role: invite.role })
      .eq("id", existing.id)
      .select("id");
    if (memberError || !memberRows || memberRows.length === 0) {
      return fail("joinFailed");
    }
  }
  // Single use: claim the invite; a lost race must not join twice.
  const { data: claimedRows, error: claimError } = await admin
    .from("staff_invites")
    .update({ accepted_at: new Date().toISOString() })
    .eq("id", invite.id)
    .is("accepted_at", null)
    .select("id");
  if (claimError || !claimedRows || claimedRows.length === 0) {
    return fail("inviteUsed");
  }
  return { ok: true };
}

async function loadPendingInvite(
  token: string,
): Promise<
  | { ok: false; errorCode: ErrorCode }
  | { ok: true; invite: StaffInviteRow & { pharmacyName: string } }
> {
  const invite = await findInviteByToken(token);
  if (!invite) return { ok: false, errorCode: "inviteInvalid" };
  const status = inviteStatus(invite);
  if (status === "accepted") return { ok: false, errorCode: "inviteUsed" };
  if (status === "revoked") return { ok: false, errorCode: "inviteCancelled" };
  if (status === "expired") return { ok: false, errorCode: "inviteExpired" };
  return { ok: true, invite };
}

/** Join with name + password (new account, or existing account proof). */
export async function joinWithPasswordAction(
  token: string,
  formData: FormData,
): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return fail("inviteNotReady");
  const parsed = joinStaffSchema.safeParse({
    name: formData.get("name"),
    password: formData.get("password"),
  });
  if (!parsed.success) {
    return fail("joinNamePasswordInvalid");
  }
  const loaded = await loadPendingInvite(token);
  if (!loaded.ok) return fail(loaded.errorCode);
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
      return fail("accountExistsEnterPassword");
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
      return fail("accountCreateFailed");
    }
    userId = created.user.id;
    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: invite.email,
      password: parsed.data.password,
    });
    if (signInError) {
      return fail("accountCreatedLogIn");
    }
  }
  const accepted = await acceptInvite(invite, userId);
  if (!accepted.ok) return accepted;
  redirect("/dashboard");
}

/** Join while signed in (Google path): email must match the invite. */
export async function joinSignedInAction(token: string): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return fail("inviteNotReady");
  const user = await getCurrentUser();
  if (!user) return fail("signInFirst");
  const loaded = await loadPendingInvite(token);
  if (!loaded.ok) return fail(loaded.errorCode);
  if ((user.email ?? "").toLowerCase() !== loaded.invite.email) {
    return fail("inviteForOtherEmail", {
      params: { email: loaded.invite.email },
    });
  }
  const accepted = await acceptInvite(loaded.invite, user.id);
  if (!accepted.ok) return accepted;
  redirect("/dashboard");
}
