import { describe, expect, it } from "vitest";
import {
  fillSalesByDay,
  monthRanges,
  previousDay,
  trendPercent,
} from "@/lib/dashboard";

describe("trendPercent", () => {
  it("returns the percent change", () => {
    expect(trendPercent(150, 100)).toBeCloseTo(50);
    expect(trendPercent(80, 100)).toBeCloseTo(-20);
    expect(trendPercent(100, 100)).toBe(0);
  });

  it("returns null when there is no previous value", () => {
    expect(trendPercent(150, 0)).toBeNull();
    expect(trendPercent(0, 0)).toBeNull();
  });
});

describe("monthRanges", () => {
  it("returns this month and last month for a mid-month day", () => {
    expect(monthRanges("2026-12-01")).toEqual({
      monthStart: "2026-12-01",
      monthEnd: "2026-12-01",
      prevStart: "2026-11-01",
      prevEnd: "2026-11-30",
    });
  });

  it("wraps to December of the previous year in January", () => {
    expect(monthRanges("2027-01-15")).toEqual({
      monthStart: "2027-01-01",
      monthEnd: "2027-01-15",
      prevStart: "2026-12-01",
      prevEnd: "2026-12-31",
    });
  });

  it("handles February in a leap year", () => {
    expect(monthRanges("2028-03-10")).toEqual({
      monthStart: "2028-03-01",
      monthEnd: "2028-03-10",
      prevStart: "2028-02-01",
      prevEnd: "2028-02-29",
    });
  });
});

describe("previousDay", () => {
  it("goes back one day, across a month boundary", () => {
    expect(previousDay("2026-12-01")).toBe("2026-11-30");
    expect(previousDay("2027-01-01")).toBe("2026-12-31");
  });
});

describe("fillSalesByDay", () => {
  it("fills missing days with 0 and keeps the given days", () => {
    const points = fillSalesByDay(
      [
        { day: "2026-12-01", net_sales: 130 },
        { day: "2026-12-03", net_sales: 240 },
      ],
      "2026-12-01",
      "2026-12-03",
    );
    expect(points).toEqual([
      { date: "2026-12-01", label: "1 Dec", net: 130 },
      { date: "2026-12-02", label: "2 Dec", net: 0 },
      { date: "2026-12-03", label: "3 Dec", net: 240 },
    ]);
  });

  it("returns one point for a single-day range", () => {
    expect(fillSalesByDay([], "2026-12-01", "2026-12-01")).toEqual([
      { date: "2026-12-01", label: "1 Dec", net: 0 },
    ]);
  });
});
