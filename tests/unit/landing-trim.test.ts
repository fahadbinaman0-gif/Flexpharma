import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { dictionaries } from "@/lib/i18n/dictionary";

/** Guards for the landing trim (owner, 2026-12-21): extra text out,
    hook features only, fewer screenshots. */
const page = readFileSync(
  path.resolve(__dirname, "../../src/app/(public)/page.tsx"),
  "utf8",
);

describe("Landing trim", () => {
  it("every plan includes 10 hook features, not 24", () => {
    const block = page.slice(
      page.indexOf("const includedFeatures"),
      page.indexOf("];", page.indexOf("const includedFeatures")),
    );
    expect(block.match(/t\.landing\.pricingFeature/g)?.length).toBe(10);
    for (const key of [
      "pricingFeaturePos",
      "pricingFeatureCatalog",
      "pricingFeatureExpiry",
      "pricingFeatureCustomers",
      "pricingFeatureWhatsapp",
      "pricingFeatureReports",
      "pricingFeatureRoles",
      "pricingFeatureBarcode",
      "pricingFeatureOffline",
      "pricingFeatureLanguages",
    ]) {
      expect(block).toContain(key);
    }
  });

  it("screenshots trimmed to 4 strongest", () => {
    expect(page.match(/screenshot-[a-z]+-v2\.webp/g)?.length).toBe(4);
    expect(page).not.toContain("screenshot-reports.webp");
    expect(page).not.toContain("screenshot-expenses.webp");
  });

  it("copy is short in EN and BN", () => {
    for (const locale of ["en", "bn"] as const) {
      const l = dictionaries[locale].landing;
      expect(l.heroSubtitle.length).toBeLessThan(140);
      expect(l.heroNote.length).toBeLessThan(70);
      expect(l.pricingSubtitle.length).toBeLessThan(120);
      expect(l.featurePosBody.length).toBeLessThan(90);
      expect(l.ctaSubtitle.length).toBeLessThan(70);
    }
    expect(dictionaries.en.landing.pricingFeatureCatalog).toContain("DGDA");
    expect(dictionaries.bn.landing.pricingFeatureOffline).toContain("অফলাইন");
  });

  it("honest rules kept: no placeholder testimonials, live prices, sticky CTA", () => {
    expect(page).not.toContain("SHOW_TESTIMONIALS");
    expect(page).toContain("prices[key]");
    expect(page).toContain("fixed inset-x-3 bottom-3");
    expect(page).toContain("t.landing.statMedicines");
  });
});
