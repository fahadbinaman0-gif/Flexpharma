import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
const src = readFileSync(
  path.resolve(__dirname, "../../src/components/sales/pos-screen.tsx"),
  "utf8",
);
describe("POS row duplicate dosage form (owner 2026-12-19)", () => {
  it("name line has no form suffix; icon tile label remains", () => {
    expect(src).not.toContain("` · ${entry.medicine.dosage_form}`");
    expect(src).not.toContain("` · ${medicine.dosage_form}`");
    expect(src).not.toContain("` · ${entry.dosage_form}`");
    expect(src).toContain("formTile(entry.medicine.dosage_form)");
    expect(src).toContain("text-[9px]");
  });
});
