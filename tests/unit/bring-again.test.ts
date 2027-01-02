import { describe, expect, it } from "vitest";
import {
  bringAgainKey,
  bringAgainPurchaseLines,
  cleanBringAgainName,
  dedupeBringAgain,
  groupBringAgainByCompany,
  isLowStockForBringAgain,
  isMissingBringAgainTable,
  normalizeBringAgainName,
  sortBringAgain,
  type BringAgainItem,
} from "@/lib/bring-again";

function item(overrides: Partial<BringAgainItem> & { id: string }): BringAgainItem {
  return {
    medicineId: null,
    medicineName: "Napa 500 mg",
    note: null,
    qtyNote: null,
    status: "pending",
    createdAt: "2027-01-01T10:00:00.000Z",
    broughtAt: null,
    ...overrides,
  };
}

describe("cleanBringAgainName", () => {
  it("trims and collapses whitespace", () => {
    expect(cleanBringAgainName("  Napa   500  mg ")).toBe("Napa 500 mg");
  });

  it("rejects empty and over-long names", () => {
    expect(cleanBringAgainName("")).toBeNull();
    expect(cleanBringAgainName("   ")).toBeNull();
    expect(cleanBringAgainName(null)).toBeNull();
    expect(cleanBringAgainName("x".repeat(201))).toBeNull();
    expect(cleanBringAgainName("x".repeat(200))).toHaveLength(200);
  });
});

describe("bringAgainKey", () => {
  it("keys linked items by medicine, typed items by normalised name", () => {
    expect(bringAgainKey({ medicineId: "m1", medicineName: "Napa" })).toBe(
      "med:m1",
    );
    expect(
      bringAgainKey({ medicineId: null, medicineName: "  Napa   500 " }),
    ).toBe("name:napa 500");
    expect(normalizeBringAgainName("NAPA 500")).toBe("napa 500");
  });
});

describe("dedupeBringAgain", () => {
  it("keeps the oldest pending row per medicine", () => {
    const newer = item({
      id: "b",
      medicineId: "m1",
      createdAt: "2027-01-02T10:00:00.000Z",
    });
    const older = item({
      id: "a",
      medicineId: "m1",
      createdAt: "2027-01-01T10:00:00.000Z",
    });
    expect(dedupeBringAgain([newer, older]).map((i) => i.id)).toEqual(["a"]);
  });

  it("de-duplicates typed names case-insensitively", () => {
    const first = item({ id: "a", medicineName: "Seclo 20" });
    const second = item({
      id: "b",
      medicineName: " seclo  20 ",
      createdAt: "2027-01-02T10:00:00.000Z",
    });
    expect(dedupeBringAgain([first, second]).map((i) => i.id)).toEqual(["a"]);
  });

  it("keeps brought history and a fresh pending row for the same medicine", () => {
    const brought = item({
      id: "old",
      medicineId: "m1",
      status: "brought",
      createdAt: "2026-12-29T10:00:00.000Z",
      broughtAt: "2026-12-30T10:00:00.000Z",
    });
    const pending = item({ id: "new", medicineId: "m1" });
    expect(dedupeBringAgain([brought, pending]).map((i) => i.id)).toEqual([
      "old",
      "new",
    ]);
  });
});

describe("sortBringAgain", () => {
  it("puts pending first, longest-waiting at the top", () => {
    const brought = item({
      id: "brought",
      medicineName: "Aaa",
      status: "brought",
      broughtAt: "2027-01-01T12:00:00.000Z",
    });
    const newer = item({
      id: "newer",
      medicineName: "Bbb",
      createdAt: "2027-01-01T11:00:00.000Z",
    });
    const older = item({
      id: "older",
      medicineName: "Ccc",
      createdAt: "2027-01-01T09:00:00.000Z",
    });
    expect(sortBringAgain([brought, newer, older]).map((i) => i.id)).toEqual([
      "older",
      "newer",
      "brought",
    ]);
  });
});

describe("isLowStockForBringAgain", () => {
  it("offers the tap at or below a set minimum stock", () => {
    expect(isLowStockForBringAgain(5, 10)).toBe(true);
    expect(isLowStockForBringAgain(10, 10)).toBe(true);
    expect(isLowStockForBringAgain(11, 10)).toBe(false);
  });

  it("never nags when no minimum is set or stock is already zero", () => {
    expect(isLowStockForBringAgain(1, 0)).toBe(false);
    expect(isLowStockForBringAgain(0, 10)).toBe(false);
  });
});

describe("bringAgainPurchaseLines", () => {
  it("skips typed names and brought items, uses the qty note", () => {
    const lines = bringAgainPurchaseLines([
      item({ id: "a", medicineId: "m1", qtyNote: 50 }),
      item({ id: "b", medicineName: "Typed only" }),
      item({
        id: "c",
        medicineId: "m2",
        status: "brought",
        broughtAt: "2027-01-01T12:00:00.000Z",
      }),
      item({ id: "d", medicineId: "m3" }),
    ]);
    expect(lines).toEqual([
      { medicineId: "m1", quantity: 50, purchasePrice: 0, sellingPrice: 0 },
      { medicineId: "m3", quantity: 1, purchasePrice: 0, sellingPrice: 0 },
    ]);
  });
});

describe("isMissingBringAgainTable", () => {
  it("recognises the pre-migration errors only", () => {
    expect(isMissingBringAgainTable({ code: "42P01" })).toBe(true);
    expect(isMissingBringAgainTable({ code: "PGRST205" })).toBe(true);
    expect(
      isMissingBringAgainTable({
        message:
          "Could not find the table 'public.bring_again_items' in the schema cache",
      }),
    ).toBe(true);
    expect(
      isMissingBringAgainTable({ code: "42501", message: "permission denied" }),
    ).toBe(false);
    expect(isMissingBringAgainTable(null)).toBe(false);
    expect(isMissingBringAgainTable(undefined)).toBe(false);
  });
});

describe("groupBringAgainByCompany", () => {
  const companies = new Map<string, string | null>([
    ["m-napa", "Beximco"],
    ["m-seclo", "Square"],
    ["m-ace", "Square"],
    ["m-nocompany", null],
  ]);

  it("groups by company A-Z, unknown last, with overall serials", () => {
    const groups = groupBringAgainByCompany(
      [
        item({ id: "1", medicineId: "m-seclo", medicineName: "Seclo 20", createdAt: "2027-01-01T09:00:00.000Z" }),
        item({ id: "2", medicineId: "m-napa", medicineName: "Napa 500", createdAt: "2027-01-01T10:00:00.000Z" }),
        item({ id: "3", medicineName: "Typed name", createdAt: "2027-01-01T11:00:00.000Z" }),
        item({ id: "4", medicineId: "m-ace", medicineName: "Ace 500", createdAt: "2027-01-01T12:00:00.000Z" }),
        item({ id: "5", medicineId: "m-nocompany", medicineName: "NoCo", createdAt: "2027-01-01T13:00:00.000Z" }),
      ],
      companies,
    );
    expect(groups.map((g) => g.company)).toEqual(["Beximco", "Square", null]);
    expect(groups[0].items.map((r) => [r.item.id, r.serial])).toEqual([["2", 2]]);
    // Square keeps waiting order; serials stay overall (1 and 4).
    expect(groups[1].items.map((r) => [r.item.id, r.serial])).toEqual([
      ["1", 1],
      ["4", 4],
    ]);
    // Typed name and no-manufacturer medicine share the unknown group.
    expect(groups[2].items.map((r) => [r.item.id, r.serial])).toEqual([
      ["3", 3],
      ["5", 5],
    ]);
  });

  it("merges company spellings that differ only by case or spaces", () => {
    const groups = groupBringAgainByCompany(
      [
        item({ id: "1", medicineId: "m1" }),
        item({ id: "2", medicineId: "m2", createdAt: "2027-01-01T11:00:00.000Z" }),
      ],
      new Map([
        ["m1", "Square"],
        ["m2", " square "],
      ]),
    );
    expect(groups).toHaveLength(1);
    expect(groups[0].items).toHaveLength(2);
  });

  it("excludes brought history", () => {
    const groups = groupBringAgainByCompany(
      [
        item({ id: "1", medicineId: "m-napa", status: "brought", broughtAt: "2027-01-01T12:00:00.000Z" }),
      ],
      companies,
    );
    expect(groups).toEqual([]);
  });
});
