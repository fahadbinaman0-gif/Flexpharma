import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * Static guard for migration 0044: the SQL that stores the supplier's
 * invoice total/date on the purchase and re-creates the draft RPC
 * with the new parameters must actually be present. This does NOT
 * prove the columns or the function work against a live database —
 * that needs the migration run in Supabase plus a live test. It
 * only proves the migration file shipped with the required
 * statements.
 */
const migrationPath = path.resolve(
  __dirname,
  "../../supabase/migrations/0044_purchase_invoice_total.sql",
);
const sql = readFileSync(migrationPath, "utf8");

describe("Purchase invoice total migration 0044 (static checks only — not a live-DB test)", () => {
  it("adds a nullable invoice_total to purchases", () => {
    expect(sql).toContain("add column if not exists invoice_total numeric(12,2)");
    expect(sql).toContain("invoice_total is null or invoice_total >= 0");
    expect(sql).not.toContain("invoice_date");
  });

  it("drops the old 6-argument create_purchase_draft before re-creating it", () => {
    expect(sql).toContain(
      "drop function if exists public.create_purchase_draft(uuid, uuid, uuid, text, jsonb, uuid)",
    );
    expect(sql).toContain(
      "create or replace function public.create_purchase_draft(",
    );
    expect(sql).toContain("p_invoice_total numeric default null");
  });

  it("stores the invoice total on the new draft, and keeps the lines total as the sum of the lines", () => {
    expect(sql).toContain("invoice_total");
    expect(sql).toContain("p_invoice_total");
    expect(sql).toContain("v_total := v_total + (v_qty::numeric * v_purchase_price)");
  });

  it("re-applies the execute grant for the new 7-argument signature", () => {
    expect(sql).toContain(
      "revoke all on function public.create_purchase_draft(uuid, uuid, uuid, text, jsonb, uuid, numeric) from public",
    );
    expect(sql).toContain(
      "grant execute on function public.create_purchase_draft(uuid, uuid, uuid, text, jsonb, uuid, numeric) to authenticated",
    );
  });

  it("never blocks a mismatch at the database level — the check is a warning in the app", () => {
    // The only invoice-total rule the database enforces is >= 0:
    // no raise ever compares the invoice total against the lines.
    const raises = sql.match(/raise exception '[^']*'/g) ?? [];
    const invoiceRaises = raises.filter((line) =>
      line.toLowerCase().includes("invoice total"),
    );
    expect(invoiceRaises).toHaveLength(1);
    expect(invoiceRaises[0]).toContain("cannot be negative");
    expect(sql).not.toMatch(/invoice_total\s*(<>|!=)\s*v_total/);
  });
});
