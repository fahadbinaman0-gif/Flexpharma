import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { shortBatchNo } from "@/lib/medicine-labels";

const screen = readFileSync(
  path.resolve(__dirname, "../../src/components/sales/pos-screen.tsx"),
  "utf8",
);

describe("POS cart card tidy (owner 2026-12-20)", () => {
  it("shortens long generated batch numbers, keeps short ones", () => {
    expect(shortBatchNo("STK-20261206-418")).toBe("…418");
    expect(shortBatchNo("STK-20261206-756")).toBe("…756");
    expect(shortBatchNo("645")).toBe("645");
    expect(shortBatchNo("A123")).toBe("A123");
    expect(shortBatchNo("")).toBeNull();
    expect(shortBatchNo(null)).toBeNull();
  });

  it("cart: trash beside total on top line, controls one row", () => {
    const cart = screen.slice(screen.indexOf("Tidy cart card"));
    const trash = cart.indexOf("t.pos.removeFromCart");
    const controls = cart.indexOf("flex flex-nowrap items-center");
    expect(trash).toBeGreaterThan(-1);
    expect(controls).toBeGreaterThan(trash);
    expect(screen).toContain("shortBatchNo(entry.fefoBatch.batchNo)");
    expect(screen).toContain("formatMonthYearBD(entry.fefoBatch.expiryDate, locale)");
  });
});
