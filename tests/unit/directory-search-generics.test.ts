import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * Directory search, generic rows (Patient Aid video, 2026-12-08):
 * typing a generic name ("cefixime", "napa") offers the generic's
 * brand list in the dropdown, and Enter on an exact generic opens
 * that list instead of the brands search.
 */
const dictionary = readFileSync(
  path.resolve(__dirname, "../../src/lib/i18n/dictionary.ts"),
  "utf8",
);
const actions = readFileSync(
  path.resolve(
    __dirname,
    "../../src/lib/server/directory-actions.ts",
  ),
  "utf8",
);
const search = readFileSync(
  path.resolve(
    __dirname,
    "../../src/components/directory/directory-search.tsx",
  ),
  "utf8",
);

describe("Directory search generic rows", () => {
  it("has the all-brands label, in English and Bangla", () => {
    expect(dictionary).toContain(
      'genericAllBrands: "{generic} — all brands"',
    );
    expect(dictionary).toContain(
      'genericAllBrands: "{generic} — সব ব্র্যান্ড"',
    );
  });

  it("has a server action returning the generics for a term", () => {
    expect(actions).toContain("searchDirectoryGenericsAction");
    expect(actions).toContain("findGenericsForTerm");
  });

  it("fetches generics with the medicine suggestions", () => {
    expect(search).toContain("searchDirectoryGenericsAction");
    expect(search).toContain("setGenerics(foundGenerics)");
  });

  it("renders a generic row linking to the generic's brand list", () => {
    expect(search).toContain("t.directory.genericAllBrands");
    expect(search).toContain("/directory/generics/");
    expect(search).toContain("generics.map((generic, gi)");
  });

  it("walks medicines then generics with arrow keys, and Enter on an exact generic opens its list", () => {
    expect(search).toContain("totalOptions");
    expect(search).toContain("goToGeneric");
    expect(search).toContain("g.toLowerCase() === q.toLowerCase()");
  });
});
