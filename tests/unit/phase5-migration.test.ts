import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * Static guard for the Phase 5 migration: the SQL that creates the
 * sales tables and the create/reverse RPCs must actually be present.
 * This does NOT prove the tables or functions work against a live
 * database — that needs the migration run in Supabase plus a live
 * test. It only proves the migration file shipped with the required
 * statements.
 */
const migrationPath = path.resolve(
  __dirname,
  "../../supabase/migrations/0009_phase5_sales.sql",
);
const sql = readFileSync(migrationPath, "utf8");

describe("Phase 5 migration 0009 (static checks only — not a live-DB test)", () => {
  it("creates sales and sale_items", () => {
    expect(sql).toContain("create table if not exists public.sales");
    expect(sql).toContain("create table if not exists public.sale_items");
  });

  it("enables RLS on both tables with member-only selects", () => {
    expect(sql).toContain("alter table public.sales enable row level security");
    expect(sql).toContain("alter table public.sale_items enable row level security");
    expect(sql).toContain('"sales_select_members"');
    expect(sql).toContain('"sale_items_select_members"');
  });

  it("stores money as NUMERIC and blocks overpayment at the database level", () => {
    expect(sql).toContain("subtotal numeric(12,2)");
    expect(sql).toContain("total numeric(12,2)");
    expect(sql).toContain("paid_amount numeric(12,2)");
    expect(sql).toContain("paid_amount <= total");
  });

  it("generates unique invoice numbers and blocks duplicate idempotency keys", () => {
    expect(sql).toContain("create sequence if not exists public.sale_invoice_seq");
    expect(sql).toContain("'INV-'");
    expect(sql).toContain("unique (organization_id, invoice_no)");
    expect(sql).toContain("unique (idempotency_key)");
  });

  it("defines create_sale and reverse_sale as SECURITY DEFINER", () => {
    expect(sql).toContain("function public.create_sale(");
    expect(sql).toContain("function public.reverse_sale(");
    expect(sql.match(/security definer/g)?.length).toBeGreaterThanOrEqual(2);
  });

  it("allocates FEFO from unexpired batches only, earliest expiry first", () => {
    expect(sql).toContain("and b.expiry_date >= current_date");
    expect(sql).toContain("order by b.expiry_date asc, b.created_at asc");
  });

  it("refuses insufficient stock, over-discount and partial payment", () => {
    expect(sql).toContain("Not enough stock for %");
    expect(sql).toContain("Discount cannot be more than the sale total");
    expect(sql).toContain("Full payment is required at the sale");
  });

  it("deducts stock through SALE movements and reverses through SALE_RETURN", () => {
    expect(sql).toContain("'SALE'");
    expect(sql).toContain("'SALE_RETURN'");
    expect(sql).toContain("update public.sales set status = 'returned'");
  });

  it("records the sale payment in the shared payments table", () => {
    expect(sql).toContain("'sale', 'sale', v_sale_id,");
    expect(sql).toContain("'in', p_payment_method, v_paid");
  });

  it("never contains a real secret or credential", () => {
    expect(sql.toLowerCase()).not.toContain("service_role");
    expect(sql).not.toMatch(/sk-[a-z0-9]/i);
  });
});
