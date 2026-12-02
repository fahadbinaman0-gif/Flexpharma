import { describe, expect, it } from "vitest";
import { stockStatus } from "@/lib/validation/inventory";

describe("stockStatus", () => {
  const today = "2026-12-01";

  it("expired wins over quantity — an expired batch is never sellable", () => {
    expect(stockStatus(100, 10, "2026-11-30", today)).toBe("expired");
    expect(stockStatus(0, 10, "2026-11-30", today)).toBe("expired");
  });

  it("zero unexpired stock is out of stock", () => {
    expect(stockStatus(0, 10, "2027-01-01", today)).toBe("out_of_stock");
  });

  it("at or below the medicine's own minimum is low stock", () => {
    expect(stockStatus(10, 10, "2027-01-01", today)).toBe("low_stock");
    expect(stockStatus(3, 10, "2027-01-01", today)).toBe("low_stock");
    // A higher minimum makes the same quantity low.
    expect(stockStatus(50, 60, "2027-01-01", today)).toBe("low_stock");
  });

  it("above the minimum is in stock", () => {
    expect(stockStatus(11, 10, "2027-01-01", today)).toBe("in_stock");
    expect(stockStatus(50, 10, "2027-01-01", today)).toBe("in_stock");
  });
});
