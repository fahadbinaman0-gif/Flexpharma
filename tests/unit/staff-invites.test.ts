import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  inviteExpiry,
  inviteLimitReached,
  inviteStatus,
  resendTooSoon,
} from "@/lib/staff-invites";
import { inviteStaffSchema, joinStaffSchema } from "@/lib/validation/staff";

const read = (p: string) => readFileSync(p, "utf8");

describe("staff invites (owner 2026-12-20)", () => {
  it("status: pending/expired/accepted/revoked", () => {
    const base = { accepted_at: null, revoked_at: null, expires_at: "2027-01-01T00:00:00Z" };
    expect(inviteStatus(base, new Date("2026-12-20"))).toBe("pending");
    expect(inviteStatus(base, new Date("2027-01-02"))).toBe("expired");
    expect(inviteStatus({ ...base, accepted_at: "2026-12-20" })).toBe("accepted");
    expect(inviteStatus({ ...base, revoked_at: "2026-12-20" })).toBe("revoked");
  });

  it("expiry is 7 days, limit counts pending, resend cooldown", () => {
    const from = new Date("2026-12-20T00:00:00Z");
    expect(inviteExpiry(from).toISOString()).toBe("2026-12-27T00:00:00.000Z");
    expect(inviteLimitReached(1, 1, 2)).toBe(true);
    expect(inviteLimitReached(1, 0, 2)).toBe(false);
    expect(inviteLimitReached(99, 99, null)).toBe(false);
    expect(resendTooSoon("2026-12-20T00:00:00Z", new Date("2026-12-20T00:02:00Z"))).toBe(true);
    expect(resendTooSoon("2026-12-20T00:00:00Z", new Date("2026-12-20T00:06:00Z"))).toBe(false);
    expect(resendTooSoon(null)).toBe(false);
  });

  it("validation: invite email+role, join name+password", () => {
    expect(inviteStaffSchema.safeParse({ email: "A@B.com", role: "staff" }).success).toBe(true);
    expect(inviteStaffSchema.safeParse({ email: "nope", role: "owner" }).success).toBe(false);
    expect(joinStaffSchema.safeParse({ name: "Rahim", password: "abc12345" }).success).toBe(true);
    expect(joinStaffSchema.safeParse({ name: "", password: "short" }).success).toBe(false);
  });

  it("security wiring: hashed token, email match, single use, proxy public join", () => {
    const actions = read("src/lib/server/staff-invite-actions.ts");
    expect(actions).toContain("hashInviteToken(token)");
    expect(actions).toContain('requirePermission("staff.manage")');
    expect(actions).toContain("accepted_at");
    expect(actions).toContain("loaded.invite.email");
    const server = read("src/lib/server/staff-invites.ts");
    expect(server).toContain("noreply@flexpharma.bond");
    expect(server).toContain("RESEND_API_KEY");
    expect(read("src/proxy.ts")).toContain('"/join"');
    const migration = read("supabase/migrations/0054_staff_invites.sql");
    expect(migration).toContain("enable row level security");
    expect(migration).toContain("revoke all on public.staff_invites from anon");
    expect(migration).toContain("token_hash text not null unique");
  });

  it("login owner/staff option + staff invite card wired", () => {
    const login = read("src/app/(auth)/login/page.tsx");
    expect(login).toContain("loginAsOwner");
    expect(login).toContain("staffLoginHint");
    expect(read("src/app/(dashboard)/staff/page.tsx")).toContain("StaffInviteCard");
  });
});
