import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { resetStaffPasswordSchema } from "@/lib/validation/staff";

/**
 * Static guard for the staff password reset (2026-12-02): when a
 * staff member forgets their password the Owner sets a new one from
 * the Staff page and tells it to them — no invite email, no
 * re-creating the account. This does NOT prove anything against a
 * live database — that needs the live click-through (reset the test
 * staff password, then log in as that staff member with it).
 */
const staffActions = readFileSync(
  path.resolve(__dirname, "../../src/lib/server/staff-actions.ts"),
  "utf8",
);
const staffTable = readFileSync(
  path.resolve(
    __dirname,
    "../../src/components/staff/staff-table.tsx",
  ),
  "utf8",
);
const resetForm = readFileSync(
  path.resolve(
    __dirname,
    "../../src/components/staff/staff-reset-password-form.tsx",
  ),
  "utf8",
);
const dictionary = readFileSync(
  path.resolve(__dirname, "../../src/lib/i18n/dictionary.ts"),
  "utf8",
);

const TEST_USER_ID = "123e4567-e89b-42d3-a456-426614174000";

describe("Staff password reset — validation", () => {
  it("accepts a valid uuid + a strong password", () => {
    expect(
      resetStaffPasswordSchema.safeParse({
        userId: TEST_USER_ID,
        password: "Newpass123",
      }).success,
    ).toBe(true);
  });

  it("rejects a password shorter than 8 characters", () => {
    expect(
      resetStaffPasswordSchema.safeParse({
        userId: TEST_USER_ID,
        password: "Abc123",
      }).success,
    ).toBe(false);
  });

  it("rejects a password with letters only or numbers only", () => {
    expect(
      resetStaffPasswordSchema.safeParse({
        userId: TEST_USER_ID,
        password: "abcdefgh",
      }).success,
    ).toBe(false);
    expect(
      resetStaffPasswordSchema.safeParse({
        userId: TEST_USER_ID,
        password: "12345678",
      }).success,
    ).toBe(false);
  });

  it("rejects a non-uuid user id", () => {
    expect(
      resetStaffPasswordSchema.safeParse({
        userId: "not-a-uuid",
        password: "Newpass123",
      }).success,
    ).toBe(false);
  });
});

describe("Staff password reset — action guards", () => {
  it("gates on the Owner-only staff.manage permission", () => {
    expect(staffActions).toContain("resetStaffPasswordAction");
    const action = staffActions.slice(
      staffActions.indexOf("resetStaffPasswordAction"),
    );
    expect(action).toContain('requirePermission("staff.manage")');
  });

  it("refuses the caller's own id and the Owner's row", () => {
    const action = staffActions.slice(
      staffActions.indexOf("resetStaffPasswordAction"),
    );
    expect(action).toContain("parsed.data.userId === ctx.user.id");
    expect(action).toContain('member.role === "owner"');
  });

  it("checks the person is on this pharmacy's staff list first", () => {
    const action = staffActions.slice(
      staffActions.indexOf("resetStaffPasswordAction"),
    );
    expect(action).toContain("await listStaff()");
    expect(action).toContain("That person is not on your staff list.");
  });

  it("sets the password through the admin client and changes nothing else", () => {
    const action = staffActions.slice(
      staffActions.indexOf("resetStaffPasswordAction"),
    );
    expect(action).toContain("admin.auth.admin.updateUserById");
    expect(action).toContain("{ password: parsed.data.password }");
    // No membership write, no redirect — the Owner stays on the page.
    expect(action).not.toContain("add_staff_member");
    expect(action).not.toContain("redirect(");
  });
});

describe("Staff password reset — table + form", () => {
  it("every non-owner row shows the reset form next to the status buttons", () => {
    expect(staffTable).toContain("StaffResetPasswordForm");
    expect(staffTable).toContain(
      "<StaffResetPasswordForm userId={member.userId} />",
    );
    // The Owner's own row still has no actions at all.
    expect(staffTable).toContain("member.userId === currentUserId ? null");
  });

  it("the form uses the eye-button password input and shows success", () => {
    expect(resetForm).toContain("PasswordInput");
    expect(resetForm).toContain("resetStaffPasswordAction");
    expect(resetForm).toContain("p.passwordReset");
    expect(resetForm).toContain("p.resetPasswordHint");
    expect(resetForm).toContain("t.common.cancel");
  });

  it("the dictionary has the reset labels in both languages", () => {
    for (const key of [
      "resetPassword",
      "newPassword",
      "resetPasswordHint",
      "passwordReset",
    ]) {
      expect(dictionary).toContain(`${key}:`);
    }
    expect(dictionary).toContain("পাসওয়ার্ড রিসেট করুন");
    expect(dictionary).toContain("নতুন পাসওয়ার্ড");
  });
});
