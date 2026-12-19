import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * Logout confirmation (owner, 2026-12-19): tapping Log out used to
 * sign out at once. Every Log out entry — Settings hub row, profile
 * menu, sidebar button — now opens one shared confirm dialog, and
 * only its red Log out button runs the sign-out action.
 */
const read = (rel: string) =>
  readFileSync(path.resolve(__dirname, "../..", rel), "utf8");

describe("Logout confirmation dialog", () => {
  it("one shared dialog: Cancel + destructive Log out, Escape/backdrop close", () => {
    const dialog = read("src/components/layout/logout-confirm-dialog.tsx");
    expect(dialog).toContain('role="alertdialog"');
    expect(dialog).toContain("logoutConfirmTitle");
    expect(dialog).toContain("logoutConfirmBody");
    expect(dialog).toContain("t.common.cancel");
    expect(dialog).toContain('variant="destructive"');
    expect(dialog).toContain('"Escape"');
    expect(dialog).toContain("onConfirm");
    expect(dialog).not.toContain("signOutAction");
  });

  it("sidebar button opens the dialog instead of signing out", () => {
    const button = read("src/components/layout/logout-button.tsx");
    expect(button).toContain("LogoutConfirmDialog");
    expect(button).toContain("setConfirmOpen(true)");
    expect(button).toContain("onConfirm={() => startTransition(() => signOutAction())}");
  });

  it("profile menu opens the dialog instead of signing out", () => {
    const menu = read("src/components/layout/account-menu.tsx");
    expect(menu).toContain("LogoutConfirmDialog");
    expect(menu).toContain("setConfirmOpen(true)");
    expect(menu).toContain("onConfirm={() => startTransition(() => signOutAction())}");
  });

  it("Settings hub row opens the dialog instead of submitting", () => {
    const hub = read("src/components/settings/settings-hub.tsx");
    expect(hub).toContain("SettingsLogoutRow");
    expect(hub).not.toContain("<form action={signOutAction}");
    const row = read("src/components/settings/settings-logout-row.tsx");
    expect(row).toContain("LogoutConfirmDialog");
    expect(row).toContain("setConfirmOpen(true)");
    expect(row).toContain("onConfirm={() => startTransition(() => signOutAction())}");
  });

  it("dictionary has EN and BN confirm wording", () => {
    const dict = read("src/lib/i18n/dictionary.ts");
    expect(dict).toContain('logoutConfirmTitle: "Log out?"');
    expect(dict).toContain('logoutConfirmTitle: "লগ আউট করবেন?"');
    expect(dict).toContain("logoutConfirmBody");
  });
});
