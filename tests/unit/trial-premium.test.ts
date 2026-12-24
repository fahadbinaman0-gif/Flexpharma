import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const landingPage = readFileSync("src/app/(public)/page.tsx", "utf8");
const dictionary = readFileSync("src/lib/i18n/dictionary.ts", "utf8");

describe("trial section premium panel", () => {
  it("is one dark gradient panel with a compact timeline", () => {
    expect(landingPage).toContain("one dark premium panel");
    expect(landingPage).toContain("t.landing.trialSubtitle");
    expect(landingPage).toContain("t.landing.trialBadge");
    expect(landingPage).toContain("ring-4 ring-brand-950");
  });

  it("keeps subtitle and badge in both languages", () => {
    expect(dictionary).toContain(
      'trialSubtitle: "Three simple steps — no card needed."',
    );
    expect(dictionary).toContain('trialBadge: "14 days, completely free"');
    expect(dictionary).toContain('trialBadge: "১৪ দিন, সম্পূর্ণ ফ্রি"');
    expect(dictionary).toContain("You get an extra 7 days to pay.");
    expect(dictionary).not.toContain("7 extra days");
    expect(dictionary).toContain("your data is never deleted");
    expect(dictionary).toContain("no automatic charge");
  });
});
