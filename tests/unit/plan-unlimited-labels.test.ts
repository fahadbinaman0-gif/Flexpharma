import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const landing = readFileSync("src/app/(public)/page.tsx", "utf8");
const pricing = readFileSync("src/app/(public)/pricing/page.tsx", "utf8");
const dict = readFileSync("src/lib/i18n/dictionary.ts", "utf8");

describe("plan card unlimited labels (owner 2026-12-23)", () => {
  it("unlimited limits are named in full EN+BN", () => {
    expect(dict).toContain('unlimitedUsers: "Unlimited staff accounts"');
    expect(dict).toContain('unlimitedMedicines: "Unlimited medicines"');
    expect(dict).toContain('unlimitedBranches: "Unlimited branches"');
    expect(dict).toContain('unlimitedUsers: "আনলিমিটেড কর্মীর অ্যাকাউন্ট"');
    expect(dict).toContain('unlimitedMedicines: "আনলিমিটেড ঔষধ"');
    expect(dict).toContain('unlimitedBranches: "আনলিমিটেড শাখা"');
  });

  it("landing plan cards use the full label, never a bare Unlimited", () => {
    expect(landing).toContain("t.landing.unlimitedUsers");
    expect(landing).toContain("t.landing.unlimitedMedicines");
    expect(landing).toContain("t.landing.unlimitedBranches");
    expect(landing).not.toContain("? t.landing.unlimited");
  });

  it("pricing plan cards use the full label (incl. Professional medicines)", () => {
    expect(pricing).toContain("plan.maxUsers === null ? t.landing.unlimitedUsers");
    expect(pricing).toContain("? t.landing.unlimitedMedicines");
    expect(pricing).toContain("? t.landing.unlimitedBranches");
    expect(pricing).toContain("{unlimitedText}");
  });
});
