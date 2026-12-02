import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * Static guard for the Phase 11 migrations: the SQL that creates the
 * staff RPCs must actually be present. This does NOT prove the
 * functions work against a live database — that needs the migration
 * run in Supabase plus a live test. It only proves the migration files
 * shipped with the required statements.
 *
 * 0017 built the old invite flow (superseded 2026-12-01 — the Owner now
 * creates staff directly and sets their password). 0019 adds
 * add_staff_member, which inserts an 'active' membership instead of
 * 'invited'. The 0017 checks below stay: invite_member still exists in
 * the database and activate_invited_membership still covers old rows.
 */
const migration0017 = readFileSync(
  path.resolve(
    __dirname,
    "../../supabase/migrations/0017_phase11_staff_invites.sql",
  ),
  "utf8",
);
const migration0019 = readFileSync(
  path.resolve(
    __dirname,
    "../../supabase/migrations/0019_phase11_owner_created_staff.sql",
  ),
  "utf8",
);

const staffActions = readFileSync(
  path.resolve(__dirname, "../../src/lib/server/staff-actions.ts"),
  "utf8",
);
const callback = readFileSync(
  path.resolve(__dirname, "../../src/app/auth/callback/route.ts"),
  "utf8",
);
const authActions = readFileSync(
  path.resolve(__dirname, "../../src/lib/server/auth-actions.ts"),
  "utf8",
);

describe("Phase 11 migration 0017 (static checks only — not a live-DB test)", () => {
  it("defines invite_member with an owner gate, duplicate check and plan limit", () => {
    expect(migration0017).toContain("function public.invite_member(");
    expect(migration0017).toContain("security definer");
    expect(migration0017).toContain(
      "organization_role(p_organization_id) <> 'owner'",
    );
    expect(migration0017).toContain("only manager or staff can be invited");
    expect(migration0017).toContain("already a member of this pharmacy");
    expect(migration0017).toContain("when 'starter' then 2");
    expect(migration0017).toContain("when 'standard' then 5");
    expect(migration0017).toContain("when 'professional' then 10");
    expect(migration0017).toContain("status in ('active', 'invited')");
    expect(migration0017).toContain("Your plan allows up to % users");
    expect(migration0017).toContain("values (p_organization_id, p_user_id");
    expect(migration0017).toContain("'invited'");
  });

  it("defines activate_invited_membership for the invited user themself", () => {
    expect(migration0017).toContain(
      "function public.activate_invited_membership()",
    );
    expect(migration0017).toContain(
      "where user_id = auth.uid() and status = 'invited'",
    );
    expect(migration0017).toContain("set status = 'active'");
  });

  it("defines list_org_members with the email cast (the 0008 lesson)", () => {
    expect(migration0017).toContain("function public.list_org_members(");
    expect(migration0017).toContain("u.email::text");
    expect(migration0017).toContain(
      "public.organization_role(p_organization_id) = 'owner'",
    );
  });

  it("revokes the three RPCs from public and grants them to authenticated", () => {
    for (const fn of [
      "invite_member(uuid, uuid, text)",
      "activate_invited_membership()",
      "list_org_members(uuid)",
    ]) {
      expect(migration0017).toContain(
        `revoke all on function public.${fn} from public;`,
      );
      expect(migration0017).toContain(
        `grant execute on function public.${fn} to authenticated;`,
      );
    }
    // Callable-by-design RPCs: never revoked from authenticated (that is
    // only for internal trigger functions, see migration 0016).
    expect(migration0017).not.toMatch(/revoke .* from authenticated/);
  });

  it("contains no service-role key or secret", () => {
    expect(migration0017.toLowerCase()).not.toContain("service_role");
    expect(migration0017).not.toContain("SUPABASE_SERVICE_ROLE_KEY");
  });
});

describe("Phase 11 migration 0019 — owner-created staff (static checks only)", () => {
  it("defines add_staff_member with the same gates but an active membership", () => {
    expect(migration0019).toContain("function public.add_staff_member(");
    expect(migration0019).toContain("security definer");
    expect(migration0019).toContain(
      "organization_role(p_organization_id) <> 'owner'",
    );
    expect(migration0019).toContain("only manager or staff can be added");
    expect(migration0019).toContain("already a member of this pharmacy");
    expect(migration0019).toContain("when 'starter' then 2");
    expect(migration0019).toContain("when 'standard' then 5");
    expect(migration0019).toContain("when 'professional' then 10");
    expect(migration0019).toContain("status in ('active', 'invited')");
    expect(migration0019).toContain(
      "Your plan allows up to % users. Upgrade your plan to add more.",
    );
    expect(migration0019).toContain("values (p_organization_id, p_user_id");
    expect(migration0019).toContain("'active'");
    expect(migration0019).not.toContain("inviteUserByEmail");
  });

  it("revokes add_staff_member from public and grants it to authenticated", () => {
    expect(migration0019).toContain(
      "revoke all on function public.add_staff_member(uuid, uuid, text) from public;",
    );
    expect(migration0019).toContain(
      "grant execute on function public.add_staff_member(uuid, uuid, text) to authenticated;",
    );
    expect(migration0019).not.toMatch(/revoke .* from authenticated/);
  });

  it("contains no service-role key or secret", () => {
    expect(migration0019.toLowerCase()).not.toContain("service_role");
    expect(migration0019).not.toContain("SUPABASE_SERVICE_ROLE_KEY");
  });
});

describe("Phase 11 staff actions (static checks)", () => {
  it("gates every action on staff.manage and never trusts the browser", () => {
    expect(staffActions).toContain('requirePermission("staff.manage")');
    expect(staffActions).toContain("createAdminClient()");
    expect(staffActions).toContain('supabase.rpc("add_staff_member"');
    expect(staffActions).toContain("admin.auth.admin.createUser");
    expect(staffActions).toContain("email_confirm: true");
    // No invite email is sent any more.
    expect(staffActions).not.toContain("inviteUserByEmail");
    expect(staffActions).not.toContain("invite_member");
    // No organization_id, role or limit ever comes from the form.
    // (The anon-key NAME appears only inside the not-configured error
    // message, as in every other actions file — never a key value.)
    expect(staffActions).not.toContain('formData.get("organization');
  });

  it("refuses self-add, self-status-change and owner deactivation", () => {
    expect(staffActions).toContain("That is your own email address.");
    expect(staffActions).toContain("You cannot change your own status.");
    expect(staffActions).toContain(
      "The pharmacy owner cannot be deactivated.",
    );
  });

  it("activates invited memberships after login and after the auth callback", () => {
    expect(callback).toContain('supabase.rpc("activate_invited_membership")');
    expect(authActions).toContain(
      'supabase.rpc("activate_invited_membership")',
    );
  });
});
