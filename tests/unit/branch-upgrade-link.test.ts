import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(__dirname, "..", "..", "src");

function read(rel: string): string {
  return readFileSync(join(root, rel), "utf8");
}

describe("branch plan-limit upgrade link (user, 2026-12-04)", () => {
  it("the branch limit error carries an upgradeLink flag", () => {
    const actions = read("lib/server/branch-actions.ts");
    expect(actions).toContain("upgradeLink: true");
    expect(actions).toContain("Your plan allows up to");
  });

  it("the branch form renders 'Upgrade your plan' as a link to the subscription page", () => {
    const form = read("components/branches/branch-form.tsx");
    expect(form).toContain('href="/settings/subscription"');
    expect(form).toContain("Upgrade your plan");
    expect(form).toContain('split("Upgrade your plan")');
  });

  it("ActionResult supports the upgradeLink flag", () => {
    const actions = read("lib/server/auth-actions.ts");
    expect(actions).toContain("upgradeLink?: boolean");
  });
});

describe("landing stats on a phone (user, 2026-12-04)", () => {
  it("the languages stat is gone — replaced by modules and plans (2026-12-05)", () => {
    const dictionary = read("lib/i18n/dictionary.ts");
    expect(dictionary).not.toContain("statLanguages");
    expect(dictionary).not.toContain('"(Bengal and English)"');
    expect(dictionary).toContain("statModules");
    expect(dictionary).toContain("statPlans");
  });

  it("stat values shrink on small screens so ৳499.00 fits its card", () => {
    const page = read("app/(public)/page.tsx");
    expect(page).toContain("text-[1.35rem] font-bold tracking-tight text-brand-700 sm:text-3xl");
    expect(page).toContain("text-base font-semibold sm:text-lg");
  });
});
