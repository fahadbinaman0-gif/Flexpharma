import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * Static guard for the dashboard redesign migration: the SQL for the
 * three dashboard RPCs must actually be present, role-gated, and
 * granted to authenticated only. This does NOT prove the functions
 * work against a live database — that needs the migration run in
 * Supabase plus a live check. It only proves the migration file
 * shipped with the required statements.
 */
const migrationPath = path.resolve(
  __dirname,
  "../../supabase/migrations/0021_redesign_dashboard.sql",
);
const sql = readFileSync(migrationPath, "utf8");

describe("Redesign migration 0021 (static checks only — not a live-DB test)", () => {
  it("creates the three dashboard RPCs", () => {
    for (const fn of [
      "report_top_selling",
      "report_stock_summary",
      "report_payment_summary",
    ]) {
      expect(sql).toContain(
        `create or replace function public.${fn}(`,
      );
    }
  });

  it("gates every RPC to owner or manager and grants it to authenticated only", () => {
    for (const fn of [
      "report_top_selling(uuid, uuid, date, date, integer)",
      "report_stock_summary(uuid, uuid)",
      "report_payment_summary(uuid, uuid, date, date)",
    ]) {
      expect(sql).toContain(
        `revoke all on function public.${fn} from public;`,
      );
      expect(sql).toContain(
        `grant execute on function public.${fn} to authenticated;`,
      );
    }
    expect(sql).toContain(
      "raise exception 'forbidden: owner or manager only'",
    );
  });

  it("nets top selling of returns and counts only completed sales", () => {
    expect(sql).toContain("si.quantity - si.quantity_returned");
    expect(sql).toContain("s.status = 'completed'");
    expect(sql).toContain("(s.created_at at time zone 'Asia/Dhaka')::date");
  });

  it("makes the stock buckets mutually exclusive with a 10-unit low line", () => {
    expect(sql).toContain("b.quantity_on_hand > 10");
    expect(sql).toContain("b.quantity_on_hand between 1 and 10");
    expect(sql).toContain("b.quantity_on_hand = 0");
    expect(sql).toContain("b.expiry_date < current_date");
  });

  it("computes outstanding net of purchase returns", () => {
    expect(sql).toContain(
      "p.total - coalesce(pr.refund_total, 0) - p.paid_amount",
    );
  });
});
