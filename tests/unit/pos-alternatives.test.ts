import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { findSameGenericAlternatives } from "@/lib/search";

/**
 * POS same-medicine alternatives (2026-12-03): when the searched
 * brand is not in stock, the counter offers stocked brands with the
 * same generic — "napa" with no Napa in stock shows the stocked
 * Paracetamol brands (Ace, Aceta, …) instead of "no match".
 */
const read = (rel: string) =>
  readFileSync(path.resolve(__dirname, "../../", rel), "utf8");

type Entry = { medicine: { generic_name: string | null } };

const stocked: Entry[] = [
  { medicine: { generic_name: "Paracetamol" } },
  { medicine: { generic_name: "Paracetamol" } },
  { medicine: { generic_name: "Amoxicillin" } },
  { medicine: { generic_name: null } },
  { medicine: { generic_name: "Aceclofenac + Paracetamol" } },
];

describe("findSameGenericAlternatives (pure)", () => {
  it("returns only the stocked entries with a matching generic", () => {
    const found = findSameGenericAlternatives(stocked, ["Paracetamol"]);
    expect(found).toHaveLength(2);
    expect(found.every((e) => e.medicine.generic_name === "Paracetamol"))
      .toBe(true);
  });

  it("matches a combo generic exactly, not its parts", () => {
    expect(
      findSameGenericAlternatives(stocked, ["Aceclofenac + Paracetamol"]),
    ).toHaveLength(1);
    expect(findSameGenericAlternatives(stocked, ["Aceclofenac"])).toHaveLength(
      0,
    );
  });

  it("ignores case, spaces and punctuation on both sides", () => {
    expect(
      findSameGenericAlternatives(stocked, [" paracetamol "]),
    ).toHaveLength(2);
    expect(
      findSameGenericAlternatives(
        [{ medicine: { generic_name: "paracetamol" } }],
        ["Paracetamol"],
      ),
    ).toHaveLength(1);
  });

  it("returns nothing for no generics, a blank generic or a null generic", () => {
    expect(findSameGenericAlternatives(stocked, [])).toHaveLength(0);
    expect(findSameGenericAlternatives(stocked, ["", "  "])).toHaveLength(0);
    expect(findSameGenericAlternatives(stocked, ["Amoxicillin"])).toHaveLength(
      1,
    );
  });
});

describe("POS same-generic alternatives wiring (static checks only)", () => {
  it("resolves a term to generics from the catalog's top matches", () => {
    const catalog = read("src/lib/server/catalog.ts");
    expect(catalog).toContain("export async function findGenericsForTerm");
    expect(catalog).toContain("searchCatalog(term)");
    expect(catalog).toContain("generic_name");
  });

  it("exposes the lookup as a server action that ignores short terms", () => {
    const actions = read("src/lib/server/catalog-actions.ts");
    expect(actions).toContain("export async function findSameGenericAction");
    expect(actions).toContain("findGenericsForTerm(term)");
    expect(actions).toContain("term.trim().length < 2");
  });

  it("POS derives the alternatives from the catalog rows it already fetched", () => {
    const pos = read("src/components/sales/pos-screen.tsx");
    // The alternatives used to cost a second server round trip per
    // keystroke (findSameGenericAction). The generics now come off
    // the first 5 catalog rows the search already holds — the same
    // distinct-generics rule the server used — so the alternatives
    // appear with the catalog rows instead of after another lookup.
    expect(pos).toContain("useSameGenericAlternatives");
    expect(pos).not.toContain("findSameGenericAction");
    expect(pos).toContain("catalogRows.slice(0, 5)");
    expect(pos).toContain("directCount > 0");
    expect(pos).toContain("t.pos.sameGenericHeading");
    expect(pos).toContain("t.pos.sameGenericNote");
  });

  it("dictionary carries the alternatives labels in both locales", () => {
    const dictionary = read("src/lib/i18n/dictionary.ts");
    expect(dictionary).toContain('sameGenericHeading: "Same medicine');
    expect(dictionary).toContain('sameGenericNote: "Generic: {generic}"');
    expect(dictionary).toContain('sameGenericHeading: "একই ঔষধ');
    expect(dictionary).toContain('sameGenericNote: "জেনেরিক: {generic}"');
  });
});
