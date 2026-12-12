import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  averageBasket,
  bucketNetSalesByDhakaDay,
  last7DaysRange,
  revenueLast7Days,
} from "@/lib/dashboard";
import { dictionaries } from "@/lib/i18n/dictionary";
import { canPerform } from "@/lib/server/permissions";

/**
 * Feature 5: average basket + revenue for the last 7 days.
 * Both follow the "Sales today" card exactly — same sale
 * definition (completed only, total minus returns on a sale-date
 * basis, part-paid baki at full total) and same visibility (every
 * role, staff included; the report RPC stays owner/manager only,
 * so the staff path buckets raw sale rows itself).
 */

describe("averageBasket", () => {
  it("divides today's net total by today's sale count", () => {
    expect(averageBasket(1000, 4)).toBe(250);
    expect(averageBasket(123456.78, 7)).toBe(17636.68);
  });

  it("is 0 with no sales today, never NaN or Infinity", () => {
    expect(averageBasket(0, 0)).toBe(0);
    expect(averageBasket(500, 0)).toBe(0);
    expect(averageBasket(0, 3)).toBe(0);
  });

  it("rounds to the nearest paisa, half up", () => {
    expect(averageBasket(100, 3)).toBe(33.33);
    expect(averageBasket(10, 3)).toBe(3.33);
    // 201 paisa / 2 = 100.5 paisa — the half paisa rounds up.
    expect(averageBasket(2.01, 2)).toBe(1.01);
    expect(averageBasket(0.05, 2)).toBe(0.03);
  });

  it("mirrors the rounding for a negative net", () => {
    expect(averageBasket(-2.01, 2)).toBe(-1.01);
    expect(averageBasket(-100, 3)).toBe(-33.33);
  });
});

describe("last7DaysRange", () => {
  it("is today and the 6 days before it", () => {
    expect(last7DaysRange("2026-12-11")).toEqual({
      from: "2026-12-05",
      to: "2026-12-11",
    });
  });

  it("crosses month, year and leap-February boundaries", () => {
    expect(last7DaysRange("2026-12-03").from).toBe("2026-11-27");
    expect(last7DaysRange("2027-01-02").from).toBe("2026-12-27");
    expect(last7DaysRange("2028-03-01").from).toBe("2028-02-24");
  });
});

describe("revenueLast7Days", () => {
  it("zero-fills empty days and marks only today", () => {
    const points = revenueLast7Days(
      [
        { day: "2026-12-11", net_sales: 1500.5 },
        { day: "2026-12-08", net_sales: 200 },
      ],
      "2026-12-11",
      "en",
    );
    expect(points.map((p) => p.date)).toEqual([
      "2026-12-05",
      "2026-12-06",
      "2026-12-07",
      "2026-12-08",
      "2026-12-09",
      "2026-12-10",
      "2026-12-11",
    ]);
    expect(points.map((p) => p.net)).toEqual([
      0, 0, 0, 200, 0, 0, 1500.5,
    ]);
    expect(points.filter((p) => p.isToday)).toHaveLength(1);
    expect(points[6].isToday).toBe(true);
  });

  it("labels days with weekday and date, in English and Bangla", () => {
    // 11 Dec 2026 is a Friday.
    const en = revenueLast7Days([], "2026-12-11", "en");
    expect(en[6].label).toBe("Fri 11");
    expect(en[6].fullLabel).toBe("Fri, 11 Dec 2026");
    const bn = revenueLast7Days([], "2026-12-11", "bn");
    expect(bn[6].label).toContain("১১");
    expect(bn[6].fullLabel).toContain("২০২৬");
    expect(bn[6].label).not.toBe(en[6].label);
  });

  it("spans a month boundary and ignores rows outside the range", () => {
    const points = revenueLast7Days(
      [
        { day: "2026-11-20", net_sales: 999 },
        { day: "2026-12-02", net_sales: 50 },
      ],
      "2026-12-02",
      "en",
    );
    expect(points[0].date).toBe("2026-11-26");
    expect(points.map((p) => p.net)).toEqual([0, 0, 0, 0, 0, 0, 50]);
  });
});

describe("bucketNetSalesByDhakaDay (staff path)", () => {
  const sale = (
    id: string,
    created_at: string,
    total: number,
    status = "completed",
  ) => ({ id, status, total, created_at });

  it("buckets by Dhaka date across the Dhaka midnight", () => {
    const rows = bucketNetSalesByDhakaDay(
      [
        // 23:59:59 Dhaka on 11 Dec.
        sale("a", "2026-12-11T17:59:59Z", 100),
        // 00:00:00 Dhaka on 12 Dec.
        sale("b", "2026-12-11T18:00:00Z", 200),
      ],
      new Map(),
      "2026-12-06",
      "2026-12-12",
    );
    expect(rows).toEqual([
      { day: "2026-12-11", net_sales: 100 },
      { day: "2026-12-12", net_sales: 200 },
    ]);
  });

  it("nets returns against the sale's own day and skips returned sales", () => {
    const rows = bucketNetSalesByDhakaDay(
      [
        sale("a", "2026-12-10T04:00:00Z", 500),
        sale("b", "2026-12-10T05:00:00Z", 300, "returned"),
        sale("c", "2026-11-01T05:00:00Z", 900),
      ],
      new Map([["a", 125.5]]),
      "2026-12-05",
      "2026-12-11",
    );
    expect(rows).toEqual([{ day: "2026-12-10", net_sales: 374.5 }]);
  });

  it("sums in paisa, so fractions never drift", () => {
    const rows = bucketNetSalesByDhakaDay(
      [
        sale("a", "2026-12-11T04:00:00Z", 10.1),
        sale("b", "2026-12-11T05:00:00Z", 20.2),
      ],
      new Map([["a", 0.3]]),
      "2026-12-05",
      "2026-12-11",
    );
    expect(rows).toEqual([{ day: "2026-12-11", net_sales: 30 }]);
  });
});

describe("average basket + 7-day chart visibility", () => {
  const dashboardPage = readFileSync(
    path.resolve(__dirname, "../../src/app/(dashboard)/dashboard/page.tsx"),
    "utf8",
  );

  it("staff have no reports permission, so they need the raw-rows path", () => {
    expect(canPerform("staff", "reports.view")).toBe(false);
    expect(canPerform("manager", "reports.view")).toBe(true);
    expect(canPerform("owner", "reports.view")).toBe(true);
  });

  it("both render outside the reports-only blocks, like Sales today", () => {
    const avgBasketCard = dashboardPage.indexOf("t.dashboard.avgBasket");
    const chartCard = dashboardPage.indexOf("t.dashboard.revenue7Days");
    const reportsBlock = dashboardPage.indexOf(
      "{canViewReports && stockSummary && paymentSummary && (",
    );
    expect(avgBasketCard).toBeGreaterThan(-1);
    expect(chartCard).toBeGreaterThan(-1);
    expect(reportsBlock).toBeGreaterThan(-1);
    expect(avgBasketCard).toBeLessThan(reportsBlock);
    expect(chartCard).toBeLessThan(reportsBlock);
    // The card divides the Sales today figures themselves.
    expect(dashboardPage).toContain(
      "averageBasket(todayNet, todayCount)",
    );
  });

  it("owner/manager use the report RPC, staff bucket raw rows", () => {
    expect(dashboardPage).toContain(
      "getSalesByDay(null, sevenDaysFrom, today)",
    );
    expect(dashboardPage).toContain("bucketNetSalesByDhakaDay(");
  });

  it("labels exist in both languages and no M-PESA is copied", () => {
    for (const dict of [dictionaries.en, dictionaries.bn]) {
      expect(dict.dashboard.avgBasket.length).toBeGreaterThan(0);
      expect(dict.dashboard.avgBasketSub.length).toBeGreaterThan(0);
      expect(dict.dashboard.revenue7Days.length).toBeGreaterThan(0);
      expect(dict.dashboard.revenue7DaysDesc.length).toBeGreaterThan(0);
    }
    expect(dashboardPage.toLowerCase()).not.toContain("m-pesa");
    expect(dashboardPage.toLowerCase()).not.toContain("mpesa");
  });
});
