import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const page = readFileSync("src/app/(public)/page.tsx", "utf8");
const dict = readFileSync("src/lib/i18n/dictionary.ts", "utf8");

describe("why pharmacies choose Flexpharma (owner 2026-12-23)", () => {
  it("compact cards for existing features only", () => {
    expect(page).toContain("t.landing.whyTitle");
    expect(page).toContain("WifiOff");
    expect(page).toContain("FileSpreadsheet");
    expect(page).toContain("MonitorSmartphone");
    expect(page).toContain("BellRing");
    expect(page).toContain("grid-cols-2");
  });

  it("EN+BN copy, no FEFO wording", () => {
    expect(dict).toContain("Why pharmacies choose Flexpharma");
    expect(dict).toContain("কেন ফার্মেসিগুলো Flexpharma বেছে নেয়");
    expect(dict).not.toContain("FEFO");
  });
});
