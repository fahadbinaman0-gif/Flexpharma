/** Staff invite pure helpers (owner 2026-12-20). */

export const INVITE_EXPIRY_DAYS = 7;
export const INVITE_DAILY_LIMIT = 20;
export const INVITE_RESEND_COOLDOWN_MS = 5 * 60 * 1000;

export type InviteStatus = "pending" | "accepted" | "revoked" | "expired";

export function inviteStatus(
  invite: {
    accepted_at: string | null;
    revoked_at: string | null;
    expires_at: string;
  },
  now = new Date(),
): InviteStatus {
  if (invite.accepted_at) return "accepted";
  if (invite.revoked_at) return "revoked";
  if (new Date(invite.expires_at).getTime() <= now.getTime()) return "expired";
  return "pending";
}

export function inviteExpiry(from = new Date()): Date {
  return new Date(from.getTime() + INVITE_EXPIRY_DAYS * 24 * 60 * 60 * 1000);
}

/** Plan user limit incl. pending invites; maxUsers null = unlimited. */
export function inviteLimitReached(
  memberCount: number,
  pendingInvites: number,
  maxUsers: number | null,
): boolean {
  if (maxUsers === null) return false;
  return memberCount + pendingInvites >= maxUsers;
}

export function resendTooSoon(
  lastSentAt: string | null,
  now = new Date(),
): boolean {
  if (!lastSentAt) return false;
  return now.getTime() - new Date(lastSentAt).getTime() < INVITE_RESEND_COOLDOWN_MS;
}
