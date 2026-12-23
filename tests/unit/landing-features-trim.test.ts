import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { dictionaries } from "@/lib/i18n/dictionary";

const page = readFileSync(path.resolve(__dirname, "../../src/app/(public)/page.tsx"), "utf8");
const trust = readFileSync(path.resolve(__dirname, "../../src/components/landing/trust-steps.tsx"), "utf8");

describe("landing features trim (owner 2026-12-22)", () => {
  it("8 feature cards only", () => {
    expect(page.match(/title: t\.landing\.feature/g)).toHaveLength(8);
  });
  it("catalog + offline copy EN/BN, trust short", () => {
    expect(dictionaries.en.landing.featureCatalogTitle).toContain("catalog");
    expect(dictionaries.bn.landing.featureOfflineTitle).toContain("অফলাইন");
    expect(dictionaries.en.landing.trustSeparateTitle).toBe("Your data stays separate");
    expect(trust).toContain("w-12 shrink-0");
  });
  it("no duplicate mid CTA, 4 screenshots kept", () => {
    expect(page).not.toContain("midCtaTitle");
    expect(page.match(/screenshot-(dashboard|pos|stock|expiry)-v2\.webp/g)).toHaveLength(4);
  });
});
