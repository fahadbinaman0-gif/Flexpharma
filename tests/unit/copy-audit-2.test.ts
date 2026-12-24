import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const dictionary = readFileSync("src/lib/i18n/dictionary.ts", "utf8");
const faq = readFileSync("src/app/(public)/faq/page.tsx", "utf8");

describe("second copy audit (owner 2026-12-23)", () => {
  it("keeps consistent terms", () => {
    expect(dictionary).not.toContain("FEFO pricing");
    expect(dictionary).not.toContain("FEFO দামে");
    expect(dictionary).not.toContain("ডোজেজ ফর্ম");
    expect(dictionary).not.toContain("সাপ্লায়ার");
    expect(dictionary).not.toContain("No hidden charges");
    expect(dictionary).not.toContain("Min. stock");
    expect(dictionary).toContain('screenshotPos: "POS"');
  });

  it("keeps extra 7 days wording", () => {
    expect(faq).toContain("an extra 7 days");
    expect(faq).not.toContain("7 more days");
    expect(dictionary).not.toContain("7 extra days");
  });
});
