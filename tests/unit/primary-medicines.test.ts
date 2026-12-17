import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  PRIMARY_MEDICINES,
  primaryCoveredByStock,
  type PrimaryMedicineKey,
} from "@/lib/primary-medicines";

/**
 * Primary medicines (2026-12-06): the 40 fast-moving essentials a
 * new shopkeeper sees in front of them on the POS screen, each with
 * a one-tap Add to stock — nothing is ever pre-stocked, the
 * shopkeeper fills in their own real quantity, batch and prices.
 */
const read = (rel: string) =>
  readFileSync(path.resolve(__dirname, "../../", rel), "utf8");

type Sellable = {
  medicine: {
    generic_name: string | null;
    strength: string | null;
    dosage_form: string | null;
  };
};

const napa: PrimaryMedicineKey = {
  brand_name: "Napa",
  generic_name: "Paracetamol",
  strength: "500 mg",
  dosage_form: "Tablet",
};

describe("PRIMARY_MEDICINES", () => {
  it("has exactly 40 entries", () => {
    expect(PRIMARY_MEDICINES).toHaveLength(40);
  });

  it("every entry has a brand, generic, strength and form", () => {
    for (const entry of PRIMARY_MEDICINES) {
      expect(entry.brand_name.trim()).not.toBe("");
      expect(entry.generic_name.trim()).not.toBe("");
      expect(entry.strength.trim()).not.toBe("");
      expect(entry.dosage_form.trim()).not.toBe("");
    }
  });

  it("is one row per generic + strength + form — no duplicated need", () => {
    const needs = PRIMARY_MEDICINES.map(
      (entry) =>
        `${entry.generic_name} | ${entry.strength} | ${entry.dosage_form}`,
    );
    expect(new Set(needs).size).toBe(PRIMARY_MEDICINES.length);
  });

  it("has no duplicated brand + generic + strength + form row", () => {
    const keys = PRIMARY_MEDICINES.map(
      (entry) =>
        `${entry.brand_name} | ${entry.generic_name} | ${entry.strength} | ${entry.dosage_form}`,
    );
    expect(new Set(keys).size).toBe(PRIMARY_MEDICINES.length);
  });

  it("starts with the everyday essentials a counter reaches for first", () => {
    const first = PRIMARY_MEDICINES[0];
    expect(first.brand_name).toBe("Napa");
    expect(first.generic_name).toBe("Paracetamol");
    const brands = PRIMARY_MEDICINES.map((entry) => entry.brand_name);
    expect(brands).toContain("Seclo 20");
    expect(brands).toContain("Orsaline-N");
  });
});

describe("primaryCoveredByStock (pure)", () => {
  it("is covered by any stocked brand with the same generic + strength + form", () => {
    const sellable: Sellable[] = [
      {
        medicine: {
          generic_name: "Paracetamol",
          strength: "500 mg",
          dosage_form: "Tablet",
        },
      },
    ];
    // Ace covers the Napa row — the need is paracetamol, not the brand.
    expect(primaryCoveredByStock(napa, sellable)).toBe(true);
  });

  it("is not covered when the strength differs", () => {
    const sellable: Sellable[] = [
      {
        medicine: {
          generic_name: "Paracetamol",
          strength: "250 mg",
          dosage_form: "Tablet",
        },
      },
    ];
    expect(primaryCoveredByStock(napa, sellable)).toBe(false);
  });

  it("is not covered when the form differs", () => {
    const sellable: Sellable[] = [
      {
        medicine: {
          generic_name: "Paracetamol",
          strength: "500 mg",
          dosage_form: "Syrup",
        },
      },
    ];
    expect(primaryCoveredByStock(napa, sellable)).toBe(false);
  });

  it("is not covered when the generic differs, or when nothing is stocked", () => {
    const sellable: Sellable[] = [
      {
        medicine: {
          generic_name: "Amoxicillin",
          strength: "500 mg",
          dosage_form: "Tablet",
        },
      },
    ];
    expect(primaryCoveredByStock(napa, sellable)).toBe(false);
    expect(primaryCoveredByStock(napa, [])).toBe(false);
  });

  it("ignores case, spaces and punctuation when comparing", () => {
    const sellable: Sellable[] = [
      {
        medicine: {
          generic_name: "paracetamol",
          strength: "500mg",
          dosage_form: "tablet",
        },
      },
    ];
    expect(primaryCoveredByStock(napa, sellable)).toBe(true);
  });
});

describe("primary medicines wiring (static)", () => {
  it("the dialog opens from the Medicines page link, not a POS button (owner, 2026-12-16)", () => {
    const posScreen = read("src/components/sales/pos-screen.tsx");
    expect(posScreen).toContain("primaryOpen");
    expect(posScreen).toContain("initialPrimaryOpen");
    const medicinesPage = read("src/app/(dashboard)/medicines/page.tsx");
    expect(medicinesPage).toContain("/pos?primary=1");
    expect(posScreen).toContain("t.pos.primaryMedicinesHeading");
    expect(posScreen).toContain("t.pos.primaryMedicinesAllStocked");
    // The inline section is gone — the list lives in the dialog.
    expect(posScreen).not.toContain("outside the no-match block");
  });

  it("the POS page loads the list and passes it to the screen", () => {
    const posPage = read("src/app/(dashboard)/pos/page.tsx");
    expect(posPage).toContain("listPrimaryMedicinesAction");
    expect(posPage).toContain("primaryMedicines={primaryMedicines}");
  });

  it("the catalog lookup resolves the curated list in order", () => {
    const catalog = read("src/lib/server/catalog.ts");
    expect(catalog).toContain("listPrimaryMedicines");
    expect(catalog).toContain("PRIMARY_MEDICINES");
    const actions = read("src/lib/server/catalog-actions.ts");
    expect(actions).toContain("listPrimaryMedicinesAction");
  });

  it("the POS screen filters the dialog list to uncovered medicines", () => {
    const posScreen = read("src/components/sales/pos-screen.tsx");
    expect(posScreen).toContain("primaryMedicines: MedicineCatalogRow[]");
    expect(posScreen).toContain("primaryCoveredByStock");
    expect(posScreen).toContain("primaryNotStocked");
    expect(posScreen).toContain("t.pos.primaryMedicinesHeading");
    expect(posScreen).toContain("t.pos.primaryMedicinesNote");
  });

  it("the dialog heading appears once, not repeated in the body", () => {
    const posScreen = read("src/components/sales/pos-screen.tsx");
    // The heading is used twice, both outside the list body: the
    // dialog's aria-label and its <h2> (the POS button that also
    // used it was removed 2026-12-16). The body must not repeat it.
    const hits = posScreen.split("t.pos.primaryMedicinesHeading").length - 1;
    expect(hits).toBe(2);
  });

  it("the dictionary carries the heading, note and all-stocked line in both languages", () => {
    const dictionary = read("src/lib/i18n/dictionary.ts");
    expect(dictionary).toContain("primaryMedicinesHeading");
    expect(dictionary).toContain("primaryMedicinesNote");
    expect(dictionary).toContain("primaryMedicinesAllStocked");
    expect(dictionary).toContain('"Primary medicines"');
    expect(dictionary).toContain('"প্রাথমিক ওষুধ"');
  });
});
