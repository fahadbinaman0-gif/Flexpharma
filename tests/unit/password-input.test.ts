import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * Guard for the login password eye button: the reusable input must
 * toggle between hidden and visible, carry an accessible label, and
 * the login page must use it. This does NOT prove the click works in
 * a browser — that needs the live click-through.
 */
const passwordInput = readFileSync(
  path.resolve(__dirname, "../../src/components/ui/password-input.tsx"),
  "utf8",
);
const loginPage = readFileSync(
  path.resolve(__dirname, "../../src/app/(auth)/login/page.tsx"),
  "utf8",
);
const registerPage = readFileSync(
  path.resolve(__dirname, "../../src/app/(auth)/register/page.tsx"),
  "utf8",
);
const resetPasswordPage = readFileSync(
  path.resolve(__dirname, "../../src/app/(auth)/reset-password/page.tsx"),
  "utf8",
);
const staffCreateForm = readFileSync(
  path.resolve(
    __dirname,
    "../../src/components/staff/staff-create-form.tsx",
  ),
  "utf8",
);

describe("Login password eye button", () => {
  it("toggles the field between password and text", () => {
    expect(passwordInput).toContain('type={visible ? "text" : "password"}');
    expect(passwordInput).toContain("useState(false)");
    expect(passwordInput).toContain("setVisible");
  });

  it("uses eye icons and an accessible pressed state", () => {
    expect(passwordInput).toContain("Eye");
    expect(passwordInput).toContain("EyeOff");
    expect(passwordInput).toContain("aria-pressed={visible}");
    expect(passwordInput).toContain("t.auth.hidePassword");
    expect(passwordInput).toContain("t.auth.showPassword");
    expect(passwordInput).toContain('type="button"');
  });

  it("the login page uses the password input", () => {
    expect(loginPage).toContain("PasswordInput");
    expect(loginPage).toContain("<PasswordInput");
    expect(loginPage).not.toContain('type="password"');
  });

  it("the remaining password fields use it too (register, reset, staff create)", () => {
    // User decision 2026-12-01: the eye button goes on every password
    // field, not just login — 2 on register, 2 on reset-password, 1
    // on the staff-create form where the Owner sets a staff password.
    for (const source of [registerPage, resetPasswordPage, staffCreateForm]) {
      expect(source).toContain("PasswordInput");
      expect(source).toContain("<PasswordInput");
      expect(source).not.toContain('type="password"');
    }
    expect(registerPage).toContain('id="password"');
    expect(registerPage).toContain('id="confirmPassword"');
    expect(resetPasswordPage).toContain('id="password"');
    expect(resetPasswordPage).toContain('id="confirmPassword"');
    expect(staffCreateForm).toContain('id="password"');
  });
});
