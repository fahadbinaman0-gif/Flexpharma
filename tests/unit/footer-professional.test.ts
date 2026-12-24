import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { dictionaries } from "@/lib/i18n/dictionary";

const layout = readFileSync("src/app/(public)/layout.tsx", "utf8");
const footer = layout.slice(layout.indexOf("<footer"));

/** Premium compact footer (owner, 2026-12-23). */
describe("footer professional", () => {
  it("dark gradient, brand row, wrapping pill links", () => {
    expect(footer).toContain("from-brand-950");
    expect(footer).toContain("flex-wrap");
    expect(footer).not.toContain("flex-col items-center gap-2.5 text-xs font-medium uppercase");
    expect(footer).toContain("/flexpharma-mark.png");
  });
  it("keeps FA Group + developer credit links", () => {
    expect(footer).toContain("https://fagroupco.com");
    expect(footer).toContain("https://www.mdfahad.cyou/");
    expect(footer).toContain("Fahad Bin Aman");
    expect(footer).toContain("A Brand of");
  });
  it("privacy/terms labels EN+BN, sticky CTA padding", () => {
    expect(dictionaries.en.landing.footerPrivacy).toBe("Privacy");
    expect(dictionaries.bn.landing.footerPrivacy).toBe("গোপনীয়তা");
    expect(dictionaries.bn.landing.footerTerms).toBe("শর্তাবলি");
    expect(footer).toContain("pb-32");
  });
});
