import { describe, expect, it } from "vitest";
import {
  dosageFormAbbreviation,
  invoiceMedicineName,
  posMedicineName,
} from "@/lib/medicine-labels";

/**
 * Invoice item prefix (owner, 2026-12-31): each medicine on the
 * invoice carries its dosage-form abbreviation — Tab. / Cap. /
 * Syp. — matching that medicine's actual form.
 */
describe("dosageFormAbbreviation", () => {
  it("abbreviates the common forms", () => {
    expect(dosageFormAbbreviation("Tablet")).toBe("Tab.");
    expect(dosageFormAbbreviation("Capsule")).toBe("Cap.");
    expect(dosageFormAbbreviation("Syrup")).toBe("Syp.");
    expect(dosageFormAbbreviation("Suspension")).toBe("Susp.");
    expect(dosageFormAbbreviation("Injection")).toBe("Inj.");
    expect(dosageFormAbbreviation("Cream.")).toBe("Cream.");
    expect(dosageFormAbbreviation("Ointment")).toBe("Oint.");
    expect(dosageFormAbbreviation("Drops.")).toBe("Drops.");
    expect(dosageFormAbbreviation("Inhaler.")).toBe("Inhaler.");
    expect(dosageFormAbbreviation("Suppository")).toBe("Supp.");
    expect(dosageFormAbbreviation("Powder.")).toBe("Powder.");
  });

  it("keeps the distinguishing part of compound forms", () => {
    expect(dosageFormAbbreviation("MUPS Tablet")).toBe("MUPS Tab.");
    expect(dosageFormAbbreviation("DR Capsule")).toBe("DR Cap.");
    expect(dosageFormAbbreviation("Eye Drops.")).toBe("Eye Drops.");
    expect(dosageFormAbbreviation("Ear Drops.")).toBe("Ear Drops.");
    expect(dosageFormAbbreviation("Nasal Drops.")).toBe("Nasal Drops.");
    expect(dosageFormAbbreviation("Eye Ointment")).toBe("Eye Oint.");
    expect(dosageFormAbbreviation("Vaginal Tablet")).toBe("Vaginal Tab.");
    expect(dosageFormAbbreviation("Chewable Tablet")).toBe("Chewable Tab.");
    expect(dosageFormAbbreviation("IV Injection")).toBe("IV Inj.");
    expect(dosageFormAbbreviation("IV/IM Injection")).toBe("IV/IM Inj.");
    expect(dosageFormAbbreviation("HFA Inhaler.")).toBe("HFA Inhaler.");
    expect(dosageFormAbbreviation("Nasal Spray.")).toBe("Nasal Spray.");
  });

  it("drops filler words and reads through 'for' forms", () => {
    expect(dosageFormAbbreviation("Film Coated Tablet")).toBe("Tab.");
    expect(dosageFormAbbreviation("Soft Gelatin Capsule")).toBe("Cap.");
    expect(dosageFormAbbreviation("Paediatric Drops")).toBe("Drops.");
    expect(dosageFormAbbreviation("Powder For Suspension")).toBe("Powder.");
    expect(dosageFormAbbreviation("Solution For Injection")).toBe("Inj.");
    expect(dosageFormAbbreviation("Oral Suspension")).toBe("Susp.");
    expect(dosageFormAbbreviation("Metered Dose Inhaler")).toBe("Inhaler.");
  });

  it("returns null for unknown or empty forms", () => {
    expect(dosageFormAbbreviation(null)).toBeNull();
    expect(dosageFormAbbreviation(undefined)).toBeNull();
    expect(dosageFormAbbreviation("")).toBeNull();
    expect(dosageFormAbbreviation("Device")).toBeNull();
  });
});

describe("invoiceMedicineName", () => {
  it("prefixes the form abbreviation", () => {
    expect(invoiceMedicineName("Toti", "1 mg", "Tablet")).toBe(
      "Tab. Toti 1 mg",
    );
    expect(invoiceMedicineName("Amotid", "125 mg/1.25 ml", "Syrup")).toBe(
      "Syp. Amotid 125 mg/1.25 ml",
    );
    expect(invoiceMedicineName("Seclo", "20 mg", "Capsule")).toBe(
      "Cap. Seclo 20 mg",
    );
  });

  it("shows the name as-is when the form is unknown", () => {
    expect(invoiceMedicineName("Toti", "1 mg", null)).toBe("Toti 1 mg");
    expect(invoiceMedicineName("Toti", "1 mg", "Device")).toBe("Toti 1 mg");
  });

  it("does not double-prefix a name that already carries the form", () => {
    expect(invoiceMedicineName("Tab. Napa", "500 mg", "Tablet")).toBe(
      "Tab. Napa 500 mg",
    );
    expect(invoiceMedicineName("Tablet Napa", "500 mg", "Tablet")).toBe(
      "Tablet Napa 500 mg",
    );
    expect(invoiceMedicineName("Eye Drops X", "5 ml", "Eye Drops.")).toBe(
      "Eye Drops X 5 ml",
    );
  });
});

describe("posMedicineName", () => {
  it("suffixes the form abbreviation after the name (owner 2027-01-01)", () => {
    expect(posMedicineName("Napa", "500 mg", "Tablet")).toBe(
      "Napa 500 mg Tab.",
    );
    expect(posMedicineName("Seclo", "20 mg", "Capsule")).toBe(
      "Seclo 20 mg Cap.",
    );
    expect(posMedicineName("Amotid", "125 mg/5 ml", "Syrup")).toBe(
      "Amotid 125 mg/5 ml Syp.",
    );
    expect(posMedicineName("A Clox", "125 mg/1.25 ml", "Drops")).toBe(
      "A Clox 125 mg/1.25 ml Drops.",
    );
  });

  it("shows the name as-is when the form is unknown", () => {
    expect(posMedicineName("Napa", "500 mg", null)).toBe("Napa 500 mg");
    expect(posMedicineName("Napa", "500 mg", "Device")).toBe("Napa 500 mg");
  });

  it("does not double-suffix a name that already carries the form", () => {
    expect(posMedicineName("Napa Tab.", "500 mg", "Tablet")).toBe(
      "Napa Tab. 500 mg",
    );
    expect(posMedicineName("Napa Tablet", "500 mg", "Tablet")).toBe(
      "Napa Tablet 500 mg",
    );
    expect(posMedicineName("Drops A Clox", "125 mg/1.25 ml", "Drops")).toBe(
      "Drops A Clox 125 mg/1.25 ml",
    );
  });
});
