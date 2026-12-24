import { createHash, randomBytes } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  inviteExpiry,
  inviteStatus,
  type InviteStatus,
} from "@/lib/staff-invites";
import type { StaffInviteRow } from "@/lib/supabase/database.types";

/**
 * Staff invites (owner 2026-12-20) — server only, service-role table
 * (migration 0054). Every caller checks staff.manage first (owner
 * side) or presents the raw token (join side). Token: 32 random
 * bytes, only its sha256 hash is stored. Before 0054 is applied all
 * reads return null so the Staff page simply hides the invite card.
 */

export type StaffInvite = {
  id: string;
  email: string;
  role: "manager" | "staff";
  status: InviteStatus;
  expiresAt: string;
  createdAt: string;
};

export function hashInviteToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function newInviteToken(): string {
  return randomBytes(32).toString("base64url");
}

export function appBaseUrl(): string {
  return (process.env.NEXT_PUBLIC_APP_URL ?? "https://flexpharma.bond").replace(/\/$/, "");
}

export function joinUrl(token: string): string {
  return `${appBaseUrl()}/join/${token}`;
}

/** Pending/recent invites for the org, or null when table missing. */
export async function listStaffInvites(
  organizationId: string,
): Promise<StaffInvite[] | null> {
  try {
    const admin = createAdminClient();
    const { data, error } = await admin
      .from("staff_invites")
      .select("*")
      .eq("organization_id", organizationId)
      .order("created_at", { ascending: false })
      .limit(30);
    if (error || !data) return null;
    return (data as StaffInviteRow[])
      .map((row) => ({
        id: row.id,
        email: row.email,
        role: row.role,
        status: inviteStatus(row),
        expiresAt: row.expires_at,
        createdAt: row.created_at,
      }))
      .filter((i) => i.status === "pending" || i.status === "expired");
  } catch {
    return null;
  }
}

export async function findInviteByToken(
  token: string,
): Promise<(StaffInviteRow & { pharmacyName: string }) | null> {
  if (!token || token.length < 20 || token.length > 200) return null;
  try {
    const admin = createAdminClient();
    const { data, error } = await admin
      .from("staff_invites")
      .select("*")
      .eq("token_hash", hashInviteToken(token))
      .maybeSingle();
    if (error || !data) return null;
    const row = data as StaffInviteRow;
    const { data: org } = await admin
      .from("organizations")
      .select("name")
      .eq("id", row.organization_id)
      .maybeSingle();
    return { ...row, pharmacyName: org?.name ?? "Flexpharma" };
  } catch {
    return null;
  }
}

/**
 * Invite email via Resend API from the verified sender
 * noreply@flexpharma.bond (same domain Supabase SMTP uses). Needs
 * RESEND_API_KEY on the server; without it returns false and the
 * owner gets the join link to share instead — never a fake "sent".
 */
export async function sendInviteEmail(input: {
  to: string;
  pharmacyName: string;
  role: "manager" | "staff";
  token: string;
}): Promise<boolean> {
  const key = process.env.RESEND_API_KEY;
  if (!key) return false;
  const link = joinUrl(input.token);
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: "Flexpharma <noreply@flexpharma.bond>",
        to: [input.to],
        subject: `${input.pharmacyName} — Flexpharma invite`,
        text:
          `You are invited to join ${input.pharmacyName} on Flexpharma as a ${input.role}.\n\n` +
          `Open this link, set your name and password, and you are in:\n${link}\n\n` +
          `The link works for 7 days and only for this email address.\n` +
          `আপনাকে ${input.pharmacyName}-এ Flexpharma-তে যোগ দিতে আমন্ত্রণ জানানো হয়েছে। লিংকটি খুলে নাম ও পাসওয়ার্ড দিন। লিংকটি ৭ দিন কাজ করবে।`,
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export { inviteExpiry };
