import { describe, expect, it } from "vitest";
import {
  IMPORT_TEMPLATE_CSV,
  checkImportPlanLimit,
  classifyImportRows,
  detectImportMapping,
  normalizeImportRow,
  parseCsv,
  parseImportExpiry,
  parseImportPrice,
  parseImportQuantity,
  summarizeImport,
  validateImportMapping,
  type ImportCandidate,
  type ImportMapping,
  type ImportRawRow,
} from "@/lib/medicine-import";

const TODAY = "2026-12-11";

const HEADERS = [
  "Medicine name",
  "Generic name",
  "Strength",
  "Dosage form",
  "Company",
  "Quantity",
  "Batch number",
  "Expiry date",
  "Purchase price",
  "Selling price",
];

function raw(rowNumber: number, cells: string[]): ImportRawRow {
  return { rowNumber, cells };
}

function normalized(cells: string[], rowNumber = 2) {
  return normalizeImportRow(raw(rowNumber, cells), detectImportMapping(HEADERS), TODAY);
}

describe("header auto-detection", () => {
  it("maps the template headers to every field", () => {
    const mapping = detectImportMapping(HEADERS);
    expect(mapping.brandName).toBe(0);
    expect(mapping.genericName).toBe(1);
    expect(mapping.strength).toBe(2);
    expect(mapping.dosageForm).toBe(3);
    expect(mapping.manufacturer).toBe(4);
    expect(mapping.quantity).toBe(5);
    expect(mapping.batchNo).toBe(6);
    expect(mapping.expiryDate).toBe(7);
    expect(mapping.purchasePrice).toBe(8);
    expect(mapping.sellingPrice).toBe(9);
  });

  it("handles old-system variants without swapping the prices", () => {
    const mapping = detectImportMapping([
      "Product",
      "Qty",
      "Lot No",
      "Exp",
      "MRP",
      "Cost",
      "Type",
    ]);
    expect(mapping.brandName).toBe(0);
    expect(mapping.quantity).toBe(1);
    expect(mapping.batchNo).toBe(2);
    expect(mapping.expiryDate).toBe(3);
    expect(mapping.sellingPrice).toBe(4);
    expect(mapping.purchasePrice).toBe(5);
    expect(mapping.dosageForm).toBe(6);
  });

  it("detects Bangla headers", () => {
    const mapping = detectImportMapping([
      "ওষুধের নাম",
      "পরিমাণ",
      "মেয়াদ",
      "ক্রয়মূল্য",
      "বিক্রয়মূল্য",
    ]);
    expect(mapping.brandName).toBe(0);
    expect(mapping.quantity).toBe(1);
    expect(mapping.expiryDate).toBe(2);
    expect(mapping.purchasePrice).toBe(3);
    expect(mapping.sellingPrice).toBe(4);
  });

  it("rejects a mapping without a name column or with a reused column", () => {
    const mapping = detectImportMapping(HEADERS);
    expect(validateImportMapping(mapping, HEADERS.length)).toBe(true);
    expect(
      validateImportMapping({ ...mapping, brandName: null }, HEADERS.length),
    ).toBe(false);
    expect(
      validateImportMapping({ ...mapping, quantity: 0 }, HEADERS.length),
    ).toBe(false);
  });
});

describe("cell parsing", () => {
  it("parses quantities with commas and Bengali digits; blank is 0", () => {
    expect(parseImportQuantity("")).toBe(0);
    expect(parseImportQuantity("1,250")).toBe(1250);
    expect(parseImportQuantity("১০০")).toBe(100);
    expect(parseImportQuantity("10.5")).toBeNull();
    expect(parseImportQuantity("-3")).toBeNull();
    expect(parseImportQuantity("ten")).toBeNull();
  });

  it("parses prices paisa-exactly with ৳, commas and Bengali digits", () => {
    expect(parseImportPrice("")).toBeNull();
    expect(parseImportPrice("৳1,250.5")).toBe("1250.50");
    expect(parseImportPrice("Tk 6")).toBe("6.00");
    expect(parseImportPrice("১.২০")).toBe("1.20");
    expect(parseImportPrice("0")).toBe("0.00");
    expect(parseImportPrice("1.234")).toBe("invalid");
    expect(parseImportPrice("-5")).toBe("invalid");
    expect(parseImportPrice("free")).toBe("invalid");
  });

  it("parses expiry dates and never invents one", () => {
    expect(parseImportExpiry("")).toBeNull();
    expect(parseImportExpiry("2027-03-31")).toBe("2027-03-31");
    expect(parseImportExpiry("31/03/2027")).toBe("2027-03-31");
    expect(parseImportExpiry("03/2027")).toBe("2027-03-31");
    expect(parseImportExpiry("Mar 2027")).toBe("2027-03-31");
    expect(parseImportExpiry("2027-02")).toBe("2027-02-28");
    // Excel serial for 2027-03-31.
    expect(parseImportExpiry("46477")).toBe("2027-03-31");
    expect(parseImportExpiry("2027-02-30")).toBe("invalid");
    expect(parseImportExpiry("soon")).toBe("invalid");
  });
});

describe("row normalization", () => {
  it("quantity 0 imports the medicine only, with no batch", () => {
    const row = normalized(["Napa", "Paracetamol", "500 mg", "Tablet", "", "0", "", "", "", ""]);
    expect(row.errors).toEqual([]);
    expect(row.stockEligible).toBe(false);
    expect(row.batchNo).toBeNull();
  });

  it("missing expiry or selling price skips the stock, never invents values", () => {
    const noExpiry = normalized(["Napa", "", "", "", "", "100", "B1", "", "0.90", "1.20"]);
    expect(noExpiry.stockEligible).toBe(false);
    expect(noExpiry.warnings).toContain("missingExpiryStockSkipped");
    expect(noExpiry.expiryDate).toBeNull();

    const noSelling = normalized(["Napa", "", "", "", "", "100", "B1", "2027-03-31", "0.90", ""]);
    expect(noSelling.stockEligible).toBe(false);
    expect(noSelling.warnings).toContain("missingSellingPriceStockSkipped");
    expect(noSelling.sellingPrice).toBeNull();
  });

  it("missing purchase price becomes 0.00 with a warning", () => {
    const row = normalized(["Napa", "", "", "", "", "100", "B1", "2027-03-31", "", "1.20"]);
    expect(row.stockEligible).toBe(true);
    expect(row.purchasePrice).toBe("0.00");
    expect(row.warnings).toContain("missingPurchasePrice");
  });

  it("generates a stable batch number when the file has none", () => {
    const cells = ["Napa", "Paracetamol", "500 mg", "Tablet", "", "100", "", "2027-03-31", "0.90", "1.20"];
    const first = normalized(cells);
    const second = normalized(cells, 3);
    expect(first.generatedBatch).toBe(true);
    expect(first.batchNo).toMatch(/^IMPORT-[0-9A-F]{8}$/);
    expect(second.batchNo).toBe(first.batchNo);
  });

  it("flags invalid rows with reasons", () => {
    const row = normalized(["", "", "", "", "", "ten", "B1", "soon", "x", "y"]);
    expect(row.errors).toContain("nameRequired");
    expect(row.errors).toContain("quantityInvalid");
    expect(row.errors).toContain("expiryInvalid");
    expect(row.errors).toContain("purchasePriceInvalid");
    expect(row.errors).toContain("sellingPriceInvalid");
  });
});

const existing: ImportCandidate[] = [
  {
    id: "med-napa",
    brandName: "Napa",
    genericName: "Paracetamol",
    strength: "500 mg",
    dosageForm: "Tablet",
    manufacturer: "Beximco Pharmaceuticals Ltd.",
    barcode: null,
  },
];

const catalog: ImportCandidate[] = [
  {
    id: "cat-seclo",
    brandName: "Seclo",
    genericName: "Omeprazole",
    strength: "20 mg",
    dosageForm: "Capsule",
    manufacturer: "Square Pharmaceuticals Ltd.",
  },
  {
    id: "cat-ace-1",
    brandName: "Ace",
    genericName: "Paracetamol",
    strength: "500 mg",
    dosageForm: "Tablet",
    manufacturer: "Square Pharmaceuticals Ltd.",
  },
  {
    id: "cat-ace-2",
    brandName: "Ace",
    genericName: "Paracetamol",
    strength: "500 mg",
    dosageForm: "Tablet",
    manufacturer: "Other Ltd.",
  },
];

describe("classification", () => {
  it("matches an existing medicine and adds a new batch", () => {
    const rows = classifyImportRows(
      [normalized(["Napa 500", "", "", "", "", "100", "NP-9", "2027-03-31", "0.90", "1.20"])],
      existing,
      [{ medicineId: "med-napa", batchNo: "NP-1" }],
      catalog,
    );
    expect(rows[0].status).toBe("existing");
    expect(rows[0].action).toBe("add_batch");
    expect(rows[0].existingMedicineId).toBe("med-napa");
  });

  it("skips a duplicate batch — re-importing the same file adds nothing", () => {
    const rows = classifyImportRows(
      [normalized(["Napa", "Paracetamol", "500 mg", "Tablet", "", "100", "NP-1", "2027-03-31", "0.90", "1.20"])],
      existing,
      [{ medicineId: "med-napa", batchNo: "NP-1" }],
      catalog,
    );
    expect(rows[0].status).toBe("duplicate");
    expect(rows[0].action).toBe("skip");
    expect(rows[0].reasons).toContain("duplicateBatch");
  });

  it("copies exactly one catalog match, overlaying the file's fields", () => {
    const rows = classifyImportRows(
      [normalized(["Seclo", "", "20 mg", "", "", "56", "SC-1", "2027-01-31", "4.50", "6.00"])],
      existing,
      [],
      catalog,
    );
    expect(rows[0].status).toBe("catalog");
    expect(rows[0].action).toBe("create_medicine_and_batch");
    expect(rows[0].catalogId).toBe("cat-seclo");
    expect(rows[0].resolved.genericName).toBe("Omeprazole");
    expect(rows[0].resolved.manufacturer).toBe("Square Pharmaceuticals Ltd.");
  });

  it("creates as entered when several catalog rows match", () => {
    const rows = classifyImportRows(
      [normalized(["Ace", "Paracetamol", "500 mg", "Tablet", "", "10", "A1", "2027-01-31", "1.00", "1.50"])],
      existing,
      [],
      catalog,
    );
    expect(rows[0].status).toBe("create");
    expect(rows[0].reasons).toContain("multipleCatalogMatches");
  });

  it("groups repeated new medicines in one file and dedupes their batches", () => {
    const cells = ["Newmed", "Generic", "10 mg", "Tablet", "", "10", "B1", "2027-01-31", "1.00", "2.00"];
    const rows = classifyImportRows(
      [normalized(cells, 2), normalized(cells, 3), normalized([...cells.slice(0, 6), "B2", ...cells.slice(7)], 4)],
      existing,
      [],
      catalog,
    );
    expect(rows[0].action).toBe("create_medicine_and_batch");
    expect(rows[1].status).toBe("duplicate");
    expect(rows[2].action).toBe("add_batch");
    const summary = summarizeImport(rows);
    expect(summary.newMedicines).toBe(1);
    expect(summary.batchesToAdd).toBe(2);
  });

  it("marks invalid rows and counts the summary", () => {
    const rows = classifyImportRows(
      [
        normalized(["", "", "", "", "", "10", "B1", "2027-01-31", "1", "2"], 2),
        normalized(["Seclo", "", "20 mg", "", "", "0", "", "", "", ""], 3),
      ],
      existing,
      [],
      catalog,
    );
    expect(rows[0].status).toBe("invalid");
    expect(rows[1].action).toBe("create_medicine");
    const summary = summarizeImport(rows);
    expect(summary.invalid).toBe(1);
    expect(summary.newMedicines).toBe(1);
    expect(summary.batchesToAdd).toBe(0);
  });
});

describe("plan limit", () => {
  it("stops the whole import when the limit would be exceeded", () => {
    expect(checkImportPlanLimit(499, 2, 500).exceeded).toBe(true);
    expect(checkImportPlanLimit(498, 2, 500).exceeded).toBe(false);
    expect(checkImportPlanLimit(10_000, 5, null).exceeded).toBe(false);
  });
});

describe("CSV parsing and template", () => {
  it("parses quoted commas, semicolons and BOM", () => {
    expect(parseCsv('a,b\n"Hello, world",2\n')).toEqual([
      ["a", "b"],
      ["Hello, world", "2"],
    ]);
    expect(parseCsv("\uFEFFa;b\n1;2\n")).toEqual([
      ["a", "b"],
      ["1", "2"],
    ]);
  });

  it("the template headers auto-detect and its rows normalize cleanly", () => {
    const table = parseCsv(IMPORT_TEMPLATE_CSV);
    const mapping: ImportMapping = detectImportMapping(table[0]);
    expect(validateImportMapping(mapping, table[0].length)).toBe(true);
    const rows = table
      .slice(1)
      .filter((cells) => cells.some((cell) => cell.trim() !== ""))
      .map((cells, index) =>
        normalizeImportRow(raw(index + 2, cells), mapping, TODAY),
      );
    expect(rows).toHaveLength(2);
    expect(rows.every((row) => row.errors.length === 0)).toBe(true);
    expect(rows.every((row) => row.stockEligible)).toBe(true);
  });
});

describe("import wiring", () => {
  it("gates on both modules, re-parses at commit and writes via add_batch", async () => {
    const { readFileSync } = await import("node:fs");
    const server = readFileSync("src/lib/server/medicine-import.ts", "utf8");
    const actions = readFileSync(
      "src/lib/server/medicine-import-actions.ts",
      "utf8",
    );
    const page = readFileSync(
      "src/app/(dashboard)/medicines/import/page.tsx",
      "utf8",
    );
    expect(server).toContain('requirePermission("medicines.manage")');
    expect(server).toContain('requirePermission("inventory.manage")');
    expect(server).toContain('ctx.membership.role === "staff"');
    expect(server).toContain('supabase.rpc("add_batch"');
    expect(server).toContain("read-excel-file/node");
    expect(actions).toContain("forCommit: true");
    expect(actions).toContain("prepareMedicineImport(formData");
    expect(page).toContain("MedicineImport");
    expect(page).not.toContain("force-dynamic");
  });
});
