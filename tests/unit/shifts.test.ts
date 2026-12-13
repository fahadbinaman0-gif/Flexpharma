import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { NAV_ITEMS } from "@/lib/navigation";
import {
  cashSalesInShift,
  computeExpectedCash,
  computeVariance,
  isSaleInShiftWindow,
  roundBDT,
  sumCashSales,
  type ShiftSaleLike,
  type ShiftWindow,
} from "@/lib/shifts";

/**
 * Shift float + cash variance (POS, migration 0042).
 *
 * Variance formula (the same formula close_shift() applies in SQL):
 *   expected cash = opening float + cash sales in the shift window
 *   variance      = counted cash − expected cash
 * Positive = over, negative = short, zero = exact.
 */

const shift: ShiftWindow = {
  branch_id: "branch-1",
  opened_by: "user-1",
  opened_at: "2026-12-11T06:00:00.000Z",
  closed_at: "2026-12-11T12:00:00.000Z",
};

function sale(overrides: Partial<ShiftSaleLike>): ShiftSaleLike {
  return {
    branch_id: "branch-1",
    sold_by: "user-1",
    status: "completed",
    payment_method: "cash",
    paid_amount: 100,
    created_at: "2026-12-11T08:00:00.000Z",
    ...overrides,
  };
}

describe("shift variance maths", () => {
  it("expected cash is opening float + cash sales", () => {
    expect(computeExpectedCash(500, 1250)).toBe(1750);
    expect(computeExpectedCash(0, 0)).toBe(0);
    expect(computeExpectedCash(1000.5, 250.25)).toBe(1250.75);
  });

  it("variance is counted minus expected: over is positive", () => {
    expect(computeVariance(1800, 1750)).toBe(50);
  });

  it("variance is counted minus expected: short is negative", () => {
    expect(computeVariance(1700, 1750)).toBe(-50);
  });

  it("variance is zero when counted matches expected", () => {
    expect(computeVariance(1750, 1750)).toBe(0);
  });

  it("rounds to the paisa instead of leaking float error", () => {
    // 0.1 + 0.2 in floats is 0.30000000000000004 — the drawer
    // must never show that.
    expect(roundBDT(0.1 + 0.2)).toBe(0.3);
    expect(computeExpectedCash(0.1, 0.2)).toBe(0.3);
    expect(computeVariance(100.03, 100)).toBe(0.03);
  });

  it("a zero-float, zero-sale shift closes exact at zero", () => {
    expect(computeExpectedCash(0, 0)).toBe(0);
    expect(computeVariance(0, 0)).toBe(0);
  });
});

describe("cash sales total", () => {
  it("sums completed cash sales only", () => {
    expect(
      sumCashSales([
        { status: "completed", payment_method: "cash", paid_amount: 500 },
        { status: "completed", payment_method: "cash", paid_amount: 250 },
        // bKash / Nagad / card never enter the drawer.
        { status: "completed", payment_method: "bkash", paid_amount: 1000 },
        { status: "completed", payment_method: "card", paid_amount: 700 },
        // A reversed/returned sale is not a cash sale any more.
        { status: "returned", payment_method: "cash", paid_amount: 300 },
      ]),
    ).toBe(750);
  });

  it("a part-paid (baki) cash sale counts as its paid amount", () => {
    expect(
      sumCashSales([
        { status: "completed", payment_method: "cash", paid_amount: 200 },
      ]),
    ).toBe(200);
  });

  it("no cash sales is zero, not NaN", () => {
    expect(sumCashSales([])).toBe(0);
  });
});

describe("shift-window sale attribution", () => {
  it("a sale inside the window belongs to the shift", () => {
    expect(isSaleInShiftWindow(sale({}), shift)).toBe(true);
  });

  it("a sale before opening does not belong", () => {
    expect(
      isSaleInShiftWindow(sale({ created_at: "2026-12-11T05:59:59.000Z" }), shift),
    ).toBe(false);
  });

  it("a sale at the exact closing second belongs to the next shift", () => {
    expect(
      isSaleInShiftWindow(sale({ created_at: "2026-12-11T12:00:00.000Z" }), shift),
    ).toBe(false);
  });

  it("an open shift has no upper bound", () => {
    expect(
      isSaleInShiftWindow(
        sale({ created_at: "2026-12-12T08:00:00.000Z" }),
        { ...shift, closed_at: null },
      ),
    ).toBe(true);
  });

  it("cashSalesInShift filters by branch, seller, window, status and method", () => {
    const sales = [
      sale({}),
      sale({ paid_amount: 50 }),
      sale({ branch_id: "branch-2" }),
      sale({ sold_by: "user-2" }),
      sale({ created_at: "2026-12-11T13:00:00.000Z" }),
      sale({ payment_method: "nagad", paid_amount: 999 }),
      sale({ status: "returned", paid_amount: 999 }),
    ];
    expect(cashSalesInShift(sales, shift)).toEqual({ count: 2, total: 150 });
  });
});

describe("0042 shifts migration (static checks only — not a live-DB test)", () => {
  const migrationPath = path.resolve(
    __dirname,
    "../../supabase/migrations/0042_shifts.sql",
  );
  const sql = readFileSync(migrationPath, "utf8");

  it("creates the shifts table with the cash-up columns", () => {
    expect(sql).toContain("create table if not exists public.shifts");
    for (const column of [
      "organization_id",
      "branch_id",
      "opened_by",
      "opened_by_name",
      "status",
      "opened_at",
      "closed_at",
      "opening_float",
      "cash_sales_total",
      "cash_sales_count",
      "counted_cash",
      "expected_cash",
      "variance",
    ]) {
      expect(sql).toContain(column);
    }
  });

  it("enforces one open shift per user per branch", () => {
    expect(sql).toContain("idx_shifts_one_open_per_user_branch");
    expect(sql).toContain("where status = 'open'");
  });

  it("enables RLS and lets Owner/Manager see all shifts, Staff only their own", () => {
    expect(sql).toContain("alter table public.shifts enable row level security");
    expect(sql).toContain('create policy "shifts_select_members" on public.shifts');
    expect(sql).toContain("organization_role(organization_id) in ('owner', 'manager')");
    expect(sql).toContain("opened_by = auth.uid()");
  });

  it("creates the open_shift and close_shift RPCs as security definer with grants", () => {
    expect(sql).toContain("create or replace function public.open_shift(");
    expect(sql).toContain("create or replace function public.close_shift(");
    expect(sql).toContain("security definer");
    expect(sql).toContain(
      "grant execute on function public.open_shift(uuid, numeric) to authenticated",
    );
    expect(sql).toContain(
      "grant execute on function public.close_shift(uuid, numeric) to authenticated",
    );
  });

  it("computes expected cash from the float plus cash sales in the window", () => {
    expect(sql).toContain("payment_method = 'cash'");
    expect(sql).toContain("v_expected := v_shift.opening_float + v_cash_total");
    expect(sql).toContain("v_variance := p_counted_cash - v_expected");
  });

  it("never contains a real secret or credential", () => {
    expect(sql.toLowerCase()).not.toContain("service_role");
    expect(sql).not.toMatch(/sk-[a-z0-9]/i);
  });
});

describe("shift navigation", () => {
  it("sits in the sidebar right after POS under the POS permission", () => {
    // Owner, 2026-12-12: the shift card came off the POS page;
    // open/close + history live on /pos/shifts, reached from here.
    const item = NAV_ITEMS.find((nav) => nav.href === "/pos/shifts");
    expect(item).toBeDefined();
    expect(item!.labelKey).toBe("shifts");
    expect(item!.permission).toBe("pos.sell");
    const hrefs = NAV_ITEMS.map((nav) => nav.href);
    expect(hrefs.indexOf("/pos/shifts")).toBe(hrefs.indexOf("/pos") + 1);
  });
});
