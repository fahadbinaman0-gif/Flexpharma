import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * Static guard for the Phase 6 migration: the SQL that creates the
 * expenses table and the report RPCs must actually be present. This
 * does NOT prove the tables or functions work against a live
 * database — that needs the migration run in Supabase plus a live
 * test. It only proves the migration file shipped with the required
 * statements.
 */
const migrationPath = path.resolve(
  __dirname,
  "../../supabase/migrations/0014_phase6_reports_expenses.sql",
);
const sql = readFileSync(migrationPath, "utf8");

describe("Phase 6 migration 0014 (static checks only — not a live-DB test)", () => {
  it("creates the expenses table with NUMERIC money and no delete path", () => {
    expect(sql).toContain("create table if not exists public.expenses");
    expect(sql).toContain("amount numeric(12,2)");
    expect(sql).toContain("check (amount > 0)");
    expect(sql).toContain("alter table public.expenses enable row level security");
    expect(sql).toContain("expenses_select_members");
    expect(sql).toContain("expenses_insert_owner_manager");
    // Append-only: no update or delete policy on expenses.
    expect(sql).not.toContain("expenses_update");
    expect(sql).not.toContain("expenses_delete");
  });

  it("defines all nine report RPCs as SECURITY DEFINER with a role check", () => {
    for (const fn of [
      "report_sales_summary",
      "report_sales_by_day",
      "report_profit",
      "report_purchases_summary",
      "report_expenses_summary",
      "report_expenses_by_category",
      "report_stock_value",
      "report_low_stock",
      "report_expiry",
    ]) {
      expect(sql).toContain(`function public.${fn}(`);
    }
    expect(sql.match(/security definer/g)?.length).toBe(9);
    expect(sql).toContain("raise exception 'forbidden: owner or manager only'");
    expect(sql).toContain("raise exception 'forbidden: owner only'");
  });

  it("counts only completed sales and confirmed purchases", () => {
    expect(sql).toContain("s.status = 'completed'");
    expect(sql).toContain("p.status = 'confirmed'");
  });

  it("computes COGS from the batch purchase price, never the selling price", () => {
    expect(sql).toContain("si.quantity * b.purchase_price");
  });

  it("never labels sales revenue as profit and contains no interest", () => {
    const withoutComments = sql
      .split("\n")
      .filter((line) => !line.trim().startsWith("--"))
      .join("\n");
    expect(withoutComments).not.toMatch(/interest/i);
    expect(sql).toContain("gross_profit");
    expect(sql).toContain("net_profit");
  });

  it("uses the same expiry buckets as the app helper (expired/30/60/90)", () => {
    expect(sql).toContain("when b.expiry_date < current_date then 'expired'");
    expect(sql).toContain("when b.expiry_date <= current_date + 30 then '30'");
    expect(sql).toContain("when b.expiry_date <= current_date + 60 then '60'");
    expect(sql).toContain("when b.expiry_date <= current_date + 90 then '90'");
  });
});
