import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

/** Guards for the full landing professional pass (owner, 2026-12-21). */
const page = readFileSync(
  path.resolve(__dirname, "../../src/app/(public)/page.tsx"),
  "utf8",
);
const layout = readFileSync(
  path.resolve(__dirname, "../../src/app/(public)/layout.tsx"),
  "utf8",
);
const dictionary = readFileSync(
  path.resolve(__dirname, "../../src/lib/i18n/dictionary.ts"),
  "utf8",
);
const reveal = readFileSync(
  path.resolve(__dirname, "../../src/components/landing/reveal.tsx"),
  "utf8",
);

describe("Landing professional pass", () => {
  it("hero has no trust chips or note (owner 2026-12-23)", () => {
    expect(page).not.toContain("t.landing.heroChipStrip");
    expect(page).not.toContain("t.landing.heroChipLanguages");
    expect(page).not.toContain("t.landing.heroNote");
    expect(dictionary).not.toContain("heroChipStrip:");
    expect(dictionary).not.toContain("heroChipLanguages:");
  });

  it("every section uses the shared eyebrow heading", () => {
    for (const key of [
      "eyebrowIncluded",
      "eyebrowStats",
      "eyebrowFeatures",
      "eyebrowScreenshots",
      "eyebrowPricing",
      "eyebrowTrial",
    ]) {
      expect(page).toContain(`t.landing.${key}`);
      expect(dictionary).toContain(`${key}:`);
    }
  });

  it("sections reveal on scroll, reduced motion respected", () => {
    expect(page).toContain('from "@/components/landing/reveal"');
    expect(page.match(/<Reveal>/g)?.length ?? 0).toBeGreaterThanOrEqual(8);
    expect(reveal).toContain("IntersectionObserver");
    expect(reveal).toContain("prefers-reduced-motion");
  });

  it("FAQ preview links the full FAQ page, EN+BN", () => {
    expect(page).toContain("t.landing.faqTitle");
    expect(page).toContain('href="/faq"');
    expect(dictionary).toContain('"Common questions"');
    expect(dictionary).toContain("সাধারণ প্রশ্ন");
  });

  it("sticky mobile CTA, hidden from sm up", () => {
    expect(page).toContain("fixed inset-x-3 bottom-3");
    expect(page).toContain("sm:hidden");
    expect(page).toContain('href="#pricing"');
  });

  it("header trial button matches the landing gradient", () => {
    expect(layout).toContain(
      "bg-gradient-to-b from-brand-500 via-brand-600 to-brand-800",
    );
  });

  it("honest content rules unchanged", () => {
    expect(page).not.toContain("SHOW_TESTIMONIALS");
    expect(page).not.toContain("499");
    expect(page).toContain("prices[key]");
    expect(page).toContain("t.landing.statMedicines");
  });
});
