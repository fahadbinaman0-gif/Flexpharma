import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const read = (p: string) => readFileSync(path.resolve(__dirname, "../..", p), "utf8");

describe("Ready-to-use cleanup (owner 2026-12-22)", () => {
  it("no demo loading, early-access, placeholder or draft wording visible", () => {
    const dict = read("src/lib/i18n/dictionary.ts");
    const landing = read("src/app/(public)/page.tsx");
    const pricing = read("src/app/(public)/pricing/page.tsx");
    const privacy = read("src/app/(public)/privacy/page.tsx");
    const terms = read("src/app/(public)/terms/page.tsx");
    const actions = read("src/lib/server/inventory-actions.ts");
    for (const text of [dict, landing, pricing]) {
      expect(text).not.toContain("Early access pricing");
      expect(text).not.toContain("Load demo data");
    }
    expect(actions).not.toContain("seedDemoDataAction");
    expect(landing).not.toContain("Add a real customer quote");
    expect(pricing).not.toContain("proposals");
    expect(privacy).not.toContain("Draft — this page is a draft");
    expect(terms).not.toContain("Draft — this page is a draft");
    expect(dict).toContain("Monthly plans");
    expect(dict).toContain("মাসিক প্ল্যান");
  });
});
