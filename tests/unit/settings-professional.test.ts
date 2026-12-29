import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

const read = (rel: string) =>
  readFileSync(path.resolve(__dirname, "../../", rel), "utf8");

/**
 * Guard (owner, 2026-12-18): every section inside every Settings
 * card uses the professional section style — SettingsSectionCard
 * headers + sticky SettingsSaveBar, switch rows for toggles, card
 * lists instead of wide tables on Branches/Staff.
 */
describe("Settings — professional sections", () => {
  it("profile/account/password/invoice use section cards + sticky save", () => {
    for (const file of [
      "src/components/settings/pharmacy-profile-form.tsx",
      "src/components/settings/account-form.tsx",
      "src/components/settings/change-password-form.tsx",
      "src/components/settings/invoice-settings-form.tsx",
    ]) {
      const src = read(file);
      expect(src).toContain("SettingsSectionCard");
      expect(src).toContain("SettingsSaveBar");
    }
  });

  it("invoice + module access toggles are switch rows, fields unchanged", () => {
    const invoice = read("src/components/settings/invoice-settings-form.tsx");
    expect(invoice).toContain("peer-checked:bg-brand-600");
    expect(invoice).toContain("name={key}");
    const modules = read("src/components/staff/module-access-form.tsx");
    expect(modules).toContain("peer-checked:bg-gradient-to-r");
    expect(modules).toContain("name={`${role}.${module}`}");
    expect(modules).toContain("defaultChecked={initial[role][module]}");
  });

  it("branches/staff pages show usage progress + card lists, no tables", () => {
    expect(read("src/app/(dashboard)/branches/page.tsx")).toContain(
      'role="progressbar"',
    );
    expect(read("src/app/(dashboard)/staff/page.tsx")).toContain(
      'role="progressbar"',
    );
    expect(read("src/components/branches/branch-table.tsx")).not.toContain(
      "<table",
    );
    expect(read("src/components/staff/staff-table.tsx")).not.toContain(
      "<table",
    );
  });
});
