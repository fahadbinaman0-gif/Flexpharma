import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { dictionaries } from "@/lib/i18n/dictionary";
import { formatBDTNumber } from "@/lib/money";

const page = readFileSync("src/app/(public)/pricing/page.tsx", "utf8");

describe("pricing page professional (owner 2026-12-23)", () => {
  it("prices are whole taka, never 499.00", () => {
    expect(formatBDTNumber(499)).toBe("499");
    expect(formatBDTNumber(999)).toBe("999");
    expect(formatBDTNumber(1999)).toBe("1,999");
    expect(formatBDTNumber(3499)).toBe("3,499");
    expect(page).toContain("formatBDTNumber(prices[key], locale)");
  });

  it("short dictionary copy EN+BN, no long intro, no bKash/Nagad names", () => {
    for (const dict of [dictionaries.en, dictionaries.bn]) {
      expect(dict.landing.pricingPageIntro.length).toBeLessThan(140);
      expect(dict.landing.pricingPayNote).not.toMatch(/bKash|Nagad|বিকাশ|নগদ/);
    }
    expect(page).toContain("t.landing.pricingPageIntro");
    expect(page).not.toContain("no interest, no late fee");
    expect(page).not.toContain("Yearly pricing is not set yet");
  });

  it("every-plan includes strip and recommended card", () => {
    expect(page).toContain("t.landing.includedInEveryPlan");
    expect(page).toContain("t.landing.recommended");
    expect(page).toContain("getServerDictionary");
  });
});
