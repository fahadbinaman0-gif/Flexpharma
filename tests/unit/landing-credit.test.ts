import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { dictionaries } from "@/lib/i18n/dictionary";

/** Guards for the footer developer credit (owner, 2026-12-21). */
const layout = readFileSync(
  path.resolve(__dirname, "../../src/app/(public)/layout.tsx"),
  "utf8",
);

describe("Footer developer credit", () => {
  it("credit line links the name to the portfolio in a new tab", () => {
    expect(layout).toContain("t.landing.footerDevelopedBy");
    expect(layout).toContain('href="https://www.mdfahad.cyou/"');
    expect(layout).toContain("Fahad Bin Aman");
    const block = layout.slice(layout.indexOf("footerDevelopedBy"));
    expect(block).toContain('target="_blank"');
    expect(block).toContain('rel="noreferrer"');
  });

  it("EN and BN labels exist, brand line unchanged", () => {
    expect(dictionaries.en.landing.footerDevelopedBy).toBe("Developed by");
    expect(dictionaries.bn.landing.footerDevelopedBy).toBe("তৈরি করেছেন");
    expect(layout).toContain("A Brand of");
    expect(layout).toContain("https://fagroupco.com");
  });
});
