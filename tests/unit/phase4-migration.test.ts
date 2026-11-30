import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * Static guard for the Phase 4 migration: the SQL that creates the
 * supplier and purchase tables and the confirm/payment/reverse RPCs
 * must actually be present. This does NOT prove the tables, triggers
 * or functions work against a live database — that needs the migration
 * run in Supabase plus a live test. It only proves the migration file
 * shipped with the required statements.
 */
const migrationPath = path.resolve(
  __dirname,
  "../../supabase/migrations/0006_phase4_purchases.sql",
);
const sql = readFileSync(migrationPath, "utf8");

describe("Phase 4 migration 0006 (static checks only — not a live-DB test)", () => {
  it("creates suppliers, purchases, purchase_items and payments", () => {
    expect(sql).toContain("create table if not exists public.suppliers");
    expect(sql).toContain("create table if not exists public.purchases");
    expect(sql).toContain("create table if not exists public.purchase_items");
    expect(sql).toContain("create table if not exists public.payments");
  });

  it("enables RLS on all four tables", () => {
    for (const table of ["suppliers", "purchases", "purchase_items", "payments"]) {
      expect(sql).toContain(`alter table public.${table} enable row level security`);
    }
  });

  it("stores money as NUMERIC and blocks overpayment at the database level", () => {
    expect(sql).toContain("total numeric(12,2)");
    expect(sql).toContain("paid_amount numeric(12,2)");
    expect(sql).toContain("amount numeric(12,2)");
    expect(sql).toContain("paid_amount <= total");
  });

  it("blocks duplicate supplier invoices and duplicate idempotency keys", () => {
    expect(sql).toContain("unique (organization_id, supplier_id, invoice_no)");
    expect(sql).toContain("constraint payments_unique_idempotency unique (idempotency_key)");
    expect(sql).toContain("idx_purchases_idempotency_key");
  });

  it("defines create_purchase_draft, confirm_purchase, record_purchase_payment, reverse_purchase and supplier_balances as SECURITY DEFINER", () => {
    for (const fn of [
      "create_purchase_draft",
      "confirm_purchase",
      "record_purchase_payment",
      "reverse_purchase",
      "supplier_balances",
    ]) {
      expect(sql).toContain(`function public.${fn}(`);
    }
    expect(sql.match(/security definer/g)?.length).toBeGreaterThanOrEqual(5);
  });

  it("adds stock only on confirm, through PURCHASE movements", () => {
    expect(sql).toContain("'PURCHASE'");
    expect(sql).toContain("update public.purchases set status = 'confirmed'");
  });

  it("makes confirm idempotent and reversal refuse paid purchases", () => {
    expect(sql).toContain("if v_purchase.status = 'confirmed' then");
    expect(sql).toContain("Cannot reverse a purchase with recorded payments");
    expect(sql).toContain("'PURCHASE_RETURN'");
  });

  it("refuses overpayment in record_purchase_payment", () => {
    expect(sql).toContain("Payment is more than the amount due");
  });

  it("calculates supplier outstanding from confirmed purchases only", () => {
    expect(sql).toContain("sum(p.total - p.paid_amount)");
    expect(sql).toContain("p.status = 'confirmed'");
  });

  it("never contains a real secret or credential", () => {
    expect(sql.toLowerCase()).not.toContain("service_role");
    expect(sql).not.toMatch(/sk-[a-z0-9]/i);
  });
});
