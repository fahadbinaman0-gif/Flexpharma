import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  shortCompanyName,
  shortDosageFormLabel,
  splitMedicineDisplayName,
} from "@/lib/medicine-labels";

const read = (rel: string) =>
  readFileSync(path.resolve(__dirname, "../../", rel), "utf8");
const pos = read("src/components/sales/pos-screen.tsx");

describe("POS row names (owner screenshot 2026-12-20)", () => {
  it("does not repeat a strength the brand already carries", () => {
    expect(splitMedicineDisplayName("Amotid 500", "500 mg")).toEqual({
      name: "Amotid 500",
      strength: null,
    });
    expect(splitMedicineDisplayName("Fluclox 250", "250 mg")).toEqual({
      name: "Fluclox 250",
      strength: null,
    });
    expect(splitMedicineDisplayName("Levostar 1", "1 mg")).toEqual({
      name: "Levostar 1",
      strength: null,
    });
    expect(splitMedicineDisplayName("Candifast 100", "100 mg")).toEqual({
      name: "Candifast 100",
      strength: null,
    });
    expect(splitMedicineDisplayName("Seclo 20", "20 mg")).toEqual({
      name: "Seclo 20",
      strength: null,
    });
  });

  it("keeps a strength the brand does not carry, as one piece", () => {
    expect(splitMedicineDisplayName("Fast", "500 mg")).toEqual({
      name: "Fast",
      strength: "500 mg",
    });
    expect(splitMedicineDisplayName("Toti", "1 mg")).toEqual({
      name: "Toti",
      strength: "1 mg",
    });
    // Concentration qualifier survives a bare-number brand.
    expect(
      splitMedicineDisplayName("Amotid 125", "125 mg/1.25 ml"),
    ).toEqual({ name: "Amotid 125", strength: "mg/1.25 ml" });
    expect(splitMedicineDisplayName("Napa", null)).toEqual({
      name: "Napa",
      strength: null,
    });
  });

  it("shortens company names to the recognisable part", () => {
    expect(shortCompanyName("Square Pharmaceuticals PLC, Pabna")).toBe(
      "Square",
    );
    expect(shortCompanyName("Square Pharmaceuticals Ltd.")).toBe("Square");
    expect(shortCompanyName("The ACME Laboratories Ltd.")).toBe("ACME");
    expect(shortCompanyName("Everest Pharmaceuticals Ltd.")).toBe("Everest");
    expect(shortCompanyName("Advanced Chemical Industries Limited")).toBe(
      "Advanced Chemical",
    );
    expect(shortCompanyName("Biopharma Ltd.")).toBe("Biopharma");
    expect(shortCompanyName("Eskayef Pharmaceuticals Ltd.")).toBe("Eskayef");
    expect(shortCompanyName("SMC Enterprise Limited Bangladesh")).toBe(
      "SMC Enterprise",
    );
    expect(shortCompanyName(null)).toBeNull();
    expect(shortCompanyName("")).toBeNull();
  });

  it("shortens long dosage-form labels for the tile", () => {
    expect(shortDosageFormLabel("Paediatric Drops")).toBe("Drops");
    expect(shortDosageFormLabel("Powder For Suspension")).toBe("Powder");
    expect(shortDosageFormLabel("Eye Drops")).toBe("Eye Drops");
    expect(shortDosageFormLabel("Oral Solution")).toBe("Solution");
    expect(shortDosageFormLabel("IM Injection")).toBe("Injection");
    expect(shortDosageFormLabel("Film Coated Tablet")).toBe("Tablet");
    expect(shortDosageFormLabel("Tablet")).toBe("Tablet");
    expect(shortDosageFormLabel("Capsule")).toBe("Capsule");
    expect(shortDosageFormLabel(null)).toBeNull();
  });

  it("POS rows use the helpers; strength never wraps apart", () => {
    expect(pos).toContain("splitMedicineDisplayName(brand, strength)");
    expect(pos).toContain("shortCompanyName(company)");
    expect(pos).toContain("shortDosageFormLabel(dosageForm)");
    // Form suffix after the name too (owner 2027-01-01), icon
    // tile label stays; cart name carries the suffix as well.
    expect(pos).toContain("posMedicineFormSuffix(brand, strength, dosageForm)");
    expect(pos).toContain("entry.medicine.dosage_form");
    expect(pos).toContain(
      'className="whitespace-nowrap text-xs text-muted-foreground"',
    );
    // Browse / catalog / out-of-stock rows share rowText + formTile.
    expect(pos.match(/rowText\(/g)?.length).toBeGreaterThanOrEqual(3);
    expect(pos.match(/formTile\(/g)?.length).toBeGreaterThanOrEqual(3);
  });

  it("handles varied name/strength/company/form shapes (all data)", () => {
    // Strength glued to the brand, double spaces, mcg, percent,
    // combination, release suffix, concentration, no strength.
    expect(splitMedicineDisplayName("J Zinc 10mg/5ml", "10 mg/5 ml")).toEqual(
      { name: "J Zinc 10mg/5ml", strength: null },
    );
    expect(splitMedicineDisplayName("Amotid    250", "250 mg")).toEqual({
      name: "Amotid 250",
      strength: null,
    });
    expect(splitMedicineDisplayName("Thyrox 100 mcg", "100 mcg")).toEqual({
      name: "Thyrox 100 mcg",
      strength: null,
    });
    expect(splitMedicineDisplayName("Lidocaine 1%", "1 gm/100 gm")).toEqual({
      name: "Lidocaine 1%",
      strength: null,
    });
    expect(splitMedicineDisplayName("Abaclor 375 ER", "375 mg")).toEqual({
      name: "Abaclor 375 ER",
      strength: null,
    });
    expect(splitMedicineDisplayName("Napa", "120 mg/5 ml")).toEqual({
      name: "Napa",
      strength: "120 mg/5 ml",
    });
    expect(splitMedicineDisplayName("ORS Saline", null)).toEqual({
      name: "ORS Saline",
      strength: null,
    });
    expect(shortCompanyName("Renata Limited")).toBe("Renata");
    expect(shortCompanyName("Popular Pharmaceuticals Ltd.")).toBe("Popular");
    expect(shortCompanyName("SMC Enterprise Limited Bangladesh")).toBe(
      "SMC Enterprise",
    );
    expect(shortDosageFormLabel("Paediatric Drops")).toBe("Drops");
    expect(shortDosageFormLabel("Powder For Suspension")).toBe("Powder");
    expect(shortDosageFormLabel("Oral Suspension")).toBe("Suspension");
  });

  it("no screen prints raw brand + strength (shared helper everywhere)", () => {
    for (const rel of [
      "src/components/inventory/batch-form.tsx",
      "src/components/purchases/purchase-form.tsx",
      "src/components/purchases/restock-planner.tsx",
      "src/components/sales/pos-medicine-edit-dialog.tsx",
      "src/components/returns/sale-return-form.tsx",
      "src/components/inventory/inventory-batch-list.tsx",
      "src/app/(dashboard)/medicines/[id]/page.tsx",
      "src/app/(dashboard)/medicines/catalog/[id]/page.tsx",
      "src/app/(dashboard)/purchases/[id]/page.tsx",
      "src/app/(dashboard)/sales/[id]/page.tsx",
      "src/components/sales/invoice-view.tsx",
      "src/lib/invoice-pdf.ts",
      "src/lib/server/global-search.ts",
    ]) {
      const src = read(rel);
      expect(
        src.includes("medicineDisplayName(") ||
          src.includes("splitMedicineDisplayName(") ||
          // Invoice documents prefix the dosage form (Tab./Cap./Syp.)
          // via invoiceMedicineName, built on medicineDisplayName.
          src.includes("invoiceMedicineName("),
        rel,
      ).toBe(true);
      expect(src, rel).not.toMatch(/strength \? ` \$\{/);
    }
  });

  it("other compact lists show the short company too", () => {
    for (const rel of [
      "src/components/directory/catalog-medicine-row.tsx",
      "src/components/barcode/barcode-link-dialog.tsx",
      "src/components/setup/shelf-detail.tsx",
      "src/components/medicines/add-stock-button.tsx",
    ]) {
      expect(read(rel)).toContain("shortCompanyName(");
    }
  });
});
