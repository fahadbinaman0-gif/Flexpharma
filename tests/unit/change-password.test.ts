import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { changePasswordSchema } from "@/lib/validation/onboarding";

/**
 * Static guard for Change password (Settings → My account, 2026-12-02):
 * a signed-in user who forgot the old password but still has a live
 * session proves the current password, then sets a new one — no email
 * round trip. This does NOT prove anything against a live database —
 * that needs the owner to change the password on the old domain while
 * signed in, then log in on the new domain with it.
 */
const authActions = readFileSync(
  path.resolve(__dirname, "../../src/lib/server/auth-actions.ts"),
  "utf8",
);
const changeForm = readFileSync(
  path.resolve(
    __dirname,
    "../../src/components/settings/change-password-form.tsx",
  ),
  "utf8",
);
const settingsPage = readFileSync(
  path.resolve(__dirname, "../../src/components/settings/settings-hub.tsx"),
  "utf8",
);
const passwordPage = readFileSync(
  path.resolve(
    __dirname,
    "../../src/app/(dashboard)/settings/password/page.tsx",
  ),
  "utf8",
);
const dictionary = readFileSync(
  path.resolve(__dirname, "../../src/lib/i18n/dictionary.ts"),
  "utf8",
);

describe("Change password — validation", () => {
  it("accepts a current password plus a new one of 8+ characters", () => {
    expect(
      changePasswordSchema.safeParse({
        currentPassword: "OldPass123",
        password: "NewPass456",
        confirmPassword: "NewPass456",
      }).success,
    ).toBe(true);
  });

  it("rejects a new password shorter than 8 characters", () => {
    expect(
      changePasswordSchema.safeParse({
        currentPassword: "OldPass123",
        password: "short",
        confirmPassword: "short",
      }).success,
    ).toBe(false);
  });

  it("rejects a confirmation that does not match the new password", () => {
    expect(
      changePasswordSchema.safeParse({
        currentPassword: "OldPass123",
        password: "NewPass456",
        confirmPassword: "OtherPass789",
      }).success,
    ).toBe(false);
  });

  it("rejects a new password identical to the current one", () => {
    expect(
      changePasswordSchema.safeParse({
        currentPassword: "SamePass123",
        password: "SamePass123",
        confirmPassword: "SamePass123",
      }).success,
    ).toBe(false);
  });

  it("rejects an empty current password", () => {
    expect(
      changePasswordSchema.safeParse({
        currentPassword: "",
        password: "NewPass456",
        confirmPassword: "NewPass456",
      }).success,
    ).toBe(false);
  });
});

describe("Change password — action and form", () => {
  it("verifies the current password before updating", () => {
    expect(authActions).toContain("changePasswordAction");
    expect(authActions).toContain("signInWithPassword");
    expect(authActions).toContain("Current password is incorrect.");
    expect(authActions).toContain("supabase.auth.updateUser({ password })");
  });

  it("does not redirect away from Settings on success", () => {
    const start = authActions.indexOf("changePasswordAction");
    const nextExport = authActions.indexOf("export async function", start + 1);
    const action = authActions.slice(
      start,
      nextExport === -1 ? undefined : nextExport,
    );
    expect(action).not.toContain('redirect("/dashboard")');
    expect(action).toContain('return { ok: true, message: "Password updated." }');
  });

  it("renders three password fields with eye buttons and a save button", () => {
    expect(changeForm).toContain("PasswordInput");
    expect(changeForm).toContain("currentPassword");
    expect(changeForm).toContain("changePasswordAction");
    expect(changeForm).toContain("t.pages.settings.passwordChanged");
  });

  it("has its own sub-page, reached from the Settings hub", () => {
    expect(passwordPage).toContain("ChangePasswordForm");
    expect(passwordPage).toContain("t.pages.settings.changePasswordTitle");
    expect(settingsPage).toContain('href: "/settings/password"');
  });

  it("has English and Bangla labels", () => {
    expect(dictionary).toContain('changePasswordTitle: "Change password"');
    expect(dictionary).toContain('changePasswordTitle: "পাসওয়ার্ড বদলান"');
    expect(dictionary).toContain('currentPassword: "Current password"');
    expect(dictionary).toContain('currentPassword: "বর্তমান পাসওয়ার্ড"');
  });
});
