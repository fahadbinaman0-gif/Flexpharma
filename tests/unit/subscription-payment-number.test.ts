import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(__dirname, "..", "..", "src");

function read(rel: string): string {
  return readFileSync(join(root, rel), "utf8");
}

describe("subscription payment number (user, 2026-12-04)", () => {
  it("the payment form shows the bKash/Nagad number to pay to", () => {
    const form = read("components/subscriptions/subscription-payment-form.tsx");
    expect(form).toContain("01862685903");
    expect(form).toContain("t.subscription.payToLabel");
    expect(form).toContain("tel:+8801862685903");
  });

  it("the pay-to label exists in both languages", () => {
    const dictionary = read("lib/i18n/dictionary.ts");
    expect(dictionary).toContain('payToLabel: "bKash / Nagad — send money to:"');
    expect(dictionary).toContain('payToLabel: "বিকাশ / নগদ — সেন্ড মানি করুন:"');
  });
});
