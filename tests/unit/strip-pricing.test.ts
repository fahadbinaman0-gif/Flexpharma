import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  piecesPerStrip,
  stripBreakdown,
  stripPrice,
  defaultPackSize,
  tapAddQuantity,
} from "@/lib/strip-pricing";

describe("piecesPerStrip", () => {
  it("reads simple pack sizes", () => {
    expect(piecesPerStrip("10 tablets")).toBe(10);
    expect(piecesPerStrip("10")).toBe(10);
    expect(piecesPerStrip("10's")).toBe(10);
    expect(piecesPerStrip(" 15 Capsules ")).toBe(15);
    expect(piecesPerStrip("6 pcs")).toBe(6);
  });

  it("returns null for unknown or ambiguous sizes", () => {
    expect(piecesPerStrip(null)).toBeNull();
    expect(piecesPerStrip("")).toBeNull();
    expect(piecesPerStrip("1 sachet")).toBeNull();
    expect(piecesPerStrip("3 x 10")).toBeNull();
    expect(piecesPerStrip("100 ml")).toBeNull();
    expect(piecesPerStrip("1 bottle")).toBeNull();
  });
});

describe("stripPrice / stripBreakdown", () => {
  it("multiplies exactly to the paisa", () => {
    expect(stripPrice(15, 10)).toBe(150);
    expect(stripPrice(1.5, 10)).toBe(15);
    expect(stripPrice(2.75, 6)).toBe(16.5);
  });

  it("splits quantity into strips + rest", () => {
    expect(stripBreakdown(20, 10)).toEqual({ strips: 2, rest: 0 });
    expect(stripBreakdown(25, 10)).toEqual({ strips: 2, rest: 5 });
    expect(stripBreakdown(3, 10)).toEqual({ strips: 0, rest: 3 });
  });
});

describe("tapAddQuantity (tap adds 1 strip)", () => {
  it("adds a whole strip when the strip size is known", () => {
    expect(tapAddQuantity("10 tablets", 42)).toBe(10);
    expect(tapAddQuantity("10", 42, 10)).toBe(10);
  });

  it("caps at remaining stock", () => {
    expect(tapAddQuantity("10 tablets", 7)).toBe(7);
    expect(tapAddQuantity("10 tablets", 42, 38)).toBe(4);
    expect(tapAddQuantity("10 tablets", 42, 42)).toBe(0);
  });

  it("adds 1 piece when no strip size is known", () => {
    expect(tapAddQuantity(null, 42)).toBe(1);
    expect(tapAddQuantity("100 ml", 42)).toBe(1);
    expect(tapAddQuantity(null, 42, 42)).toBe(0);
  });
});

describe("POS strip display wiring", () => {
  const pos = readFileSync("src/components/sales/pos-screen.tsx", "utf8");

  it("row shows strip price, cart has +1 strip", () => {
    expect(pos).toContain("piecesPerStrip(entry.medicine.pack_size)");
    expect(pos).toContain("t.pos.addStrip");
    expect(pos).toContain("stripBreakdown(qty, pieces)");
  });

  it("tap add goes through tapAddQuantity in addToCart", () => {
    expect(pos).toContain("tapAddQuantity(");
    expect(pos).toContain("append({ medicineId: entry.medicine.id, quantity: delta })");
  });
});

describe("defaultPackSize (catalog has no pack data)", () => {
  it("tablet/capsule start at 10, owner edits exceptions", () => {
    expect(defaultPackSize("Tablet")).toBe("10");
    expect(defaultPackSize("Capsule")).toBe("10");
    expect(defaultPackSize("Film Coated Tablet")).toBe("10");
    expect(defaultPackSize("caplet")).toBe("10");
  });
  it("other forms stay empty — plain piece price", () => {
    expect(defaultPackSize("Syrup")).toBeNull();
    expect(defaultPackSize("IM Injection")).toBeNull();
    expect(defaultPackSize("Vaginal Tablet")).toBeNull();
    expect(defaultPackSize(null)).toBeNull();
    expect(defaultPackSize(undefined)).toBeNull();
  });
  it("every catalog-copy insert sets the default", () => {
    for (const file of [
      "src/lib/server/catalog-actions.ts",
      "src/lib/server/inventory-actions.ts",
      "src/lib/server/shelf-setup.ts",
      "src/lib/server/medicine-import.ts",
    ]) {
      expect(readFileSync(file, "utf8")).toContain("defaultPackSize(");
    }
  });
  it("backfill migration only fills empty tablet/capsule rows", () => {
    const sql = readFileSync(
      "supabase/migrations/0051_pack_size_default.sql",
      "utf8",
    );
    expect(sql).toContain("pack_size is null or btrim(pack_size) = ''");
    expect(sql).toContain("set pack_size = '10'");
  });
});

describe("strip price entry (batch-e pata-r dam)", () => {
  it("divides to nearest paisa, integer paisa maths", async () => {
    const { piecePriceFromStrip, entryPriceToPiece, piecePriceToEntry } =
      await import("@/lib/strip-pricing");
    expect(piecePriceFromStrip(150, 10)).toBe(15);
    expect(piecePriceFromStrip(100, 7)).toBe(14.29);
    expect(piecePriceFromStrip(100, 15)).toBe(6.67);
    expect(piecePriceFromStrip(0, 10)).toBe(0);
    expect(entryPriceToPiece(80, null)).toBe(80);
    expect(piecePriceToEntry(15, 10)).toBe(150);
    expect(piecePriceToEntry(80, null)).toBe(80);
  });

  it("re-open shows stored x pieces and re-save is stable (no drift)", async () => {
    const { piecePriceFromStrip, piecePriceToEntry } =
      await import("@/lib/strip-pricing");
    const stored = piecePriceFromStrip(100, 7); // 14.29
    const reopened = piecePriceToEntry(stored, 7); // 100.03
    expect(reopened).toBe(100.03);
    expect(piecePriceFromStrip(reopened, 7)).toBe(stored);
  });

  it("every price-entry form converts strip to piece on submit", () => {
    for (const file of [
      "src/components/sales/pos-medicine-edit-dialog.tsx",
      "src/components/inventory/batch-form.tsx",
      "src/components/inventory/batch-price-form.tsx",
      "src/components/purchases/purchase-form.tsx",
      "src/components/setup/shelf-detail.tsx",
      "src/components/medicines/add-stock-button.tsx",
    ]) {
      const src = readFileSync(file, "utf8");
      expect(src, file).toContain("entryPriceToPiece(");
      expect(src, file).toContain("PriceStrip");
    }
  });
});
