import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const page = readFileSync("src/app/(public)/page.tsx", "utf8");
const dict = readFileSync("src/lib/i18n/dictionary.ts", "utf8");

describe("hero mock + stats professional, no FEFO (owner 2026-12-23)", () => {
  it("no visible FEFO wording anywhere in dictionary or landing", () => {
    expect(dict).not.toContain("FEFO");
    expect(page).not.toContain("FEFO");
    expect(page).not.toContain("receiptFefo");
  });
  it("hero nav is one scrollable row on phone, KPI tiles + chart panel", () => {
    expect(page).toContain("overflow-x-auto");
    expect(page).toContain("grid grid-cols-2 gap-3");
    expect(page).toContain("catalogTotal");
  });
  it("stats premium compact glass tiles on gradient panel", () => {
    expect(page).toContain("Stats band — real numbers only, premium compact");
    expect(page).toContain("bg-white/[0.08]");
    expect(page).toContain("grid grid-cols-2 gap-2.5");
  });
});
