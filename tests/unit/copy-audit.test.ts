import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const dictionary = readFileSync("src/lib/i18n/dictionary.ts", "utf8");
const invites = readFileSync("src/lib/server/staff-invites.ts", "utf8");

describe("copy audit (owner 2026-12-23)", () => {
  it("has no leftover dev/demo wording in user copy", () => {
    expect(dictionary).not.toContain("Proposed prices");
    expect(dictionary).not.toContain("প্রস্তাবিত দাম");
    expect(dictionary).not.toContain("MVP");
    expect(dictionary).not.toContain("Phase 2");
    expect(dictionary).not.toContain("ফেজ ২");
    expect(dictionary).not.toContain("ডেমো ডেটা");
  });

  it("keeps one spelling per term", () => {
    expect(dictionary).not.toContain("the catalogue");
    expect(dictionary).not.toContain("drug licence");
    expect(dictionary).not.toContain("ওষুধ");
    expect(dictionary).toContain("Remove sample medicines");
  });

  it("keeps grammar fixes", () => {
    expect(dictionary).toContain("if you have any questions.");
    expect(dictionary).not.toContain("is enough");
    expect(invites).toContain("as a ${input.role}");
  });
});
