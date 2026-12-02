import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { canPerform } from "@/lib/server/permissions";
import { sanitizeCustomerTerm } from "@/lib/server/customers";

const ROOT = join(__dirname, "../..");

function read(rel: string): string {
  return readFileSync(join(ROOT, rel), "utf8");
}

/**
 * Phase 16 (part 1) static checks: the customer registry + the
 * sales.customer_id link. The credit (baki) wiring is a follow-up
 * migration once the owner decides — these tests pin down what part 1
 * must contain and must not claim.
 */
describe("Phase 16 customers — migration 0024", () => {
  const sql = read("supabase/migrations/0024_phase16_customers.sql");

  it("creates the customers table with the registry fields", () => {
    expect(sql).toContain("create table if not exists public.customers");
    for (const col of ["name text not null", "phone text", "address text", "notes text", "is_active boolean not null default true"]) {
      expect(sql).toContain(col);
    }
    expect(sql).toContain("organization_id uuid not null references public.organizations (id) on delete cascade");
  });

  it("links sales to a customer without deleting financial records", () => {
    expect(sql).toContain("add column if not exists customer_id uuid");
    expect(sql).toContain("references public.customers (id) on delete set null");
    expect(sql).toContain("idx_sales_customer_id");
  });

  it("enables RLS with member read and owner/manager write, no delete policy", () => {
    expect(sql).toContain("alter table public.customers enable row level security");
    expect(sql).toContain('"customers_select_members"');
    expect(sql).toContain('"customers_insert_owner_manager"');
    expect(sql).toContain('"customers_update_owner_manager"');
    expect(sql).not.toMatch(/for delete/i);
  });

  it("states the credit wiring is deliberately not here yet", () => {
    expect(sql).toMatch(/baki/i);
    // The names appear in the header comment (as "not here"); what
    // must not exist is an actual function definition for them.
    expect(sql).not.toContain("create or replace function public.record_due_payment");
    expect(sql).not.toContain("create or replace function public.customer_balances");
    expect(sql).not.toMatch(/^create table if not exists public\.customer_dues/m);
  });
});

describe("Phase 16 customers — migration 0025 (baki)", () => {
  const sql = read("supabase/migrations/0025_phase16_credit_sales.sql");

  it("replaces create_sale with a customer + partial-payment version", () => {
    expect(sql).toContain(
      "drop function if exists public.create_sale(uuid, uuid, jsonb, numeric, text, numeric, text, text, uuid)",
    );
    expect(sql).toContain("p_customer_id uuid default null");
    expect(sql).toContain(
      "Full payment is required unless a customer is set",
    );
    expect(sql).toContain("Payment cannot be more than the sale total");
    expect(sql).toContain(
      "grant execute on function public.create_sale(uuid, uuid, jsonb, numeric, text, numeric, text, text, uuid, uuid) to authenticated",
    );
  });

  it("defines the one canonical due as total minus returns minus net received", () => {
    expect(sql).toContain("create or replace function public.sale_due(p_sale_id uuid)");
    expect(sql).toContain("sum(sr.refund_amount)");
    expect(sql).toContain("case when p.direction = 'in' then p.amount else -p.amount end");
  });

  it("records due payments with the right guards", () => {
    expect(sql).toContain("create or replace function public.record_due_payment(");
    expect(sql).toContain("Only a completed sale can take a due payment");
    expect(sql).toContain("This sale has no customer, so it has no due");
    expect(sql).toContain("Payment is more than the due");
    expect(sql).toContain("set paid_amount = paid_amount + p_amount");
  });

  it("adds customer balances over completed sales only", () => {
    expect(sql).toContain("create or replace function public.customer_balances(p_organization_id uuid)");
    expect(sql).toContain("and s.status = 'completed'");
  });

  it("charges no interest anywhere", () => {
    expect(sql).toMatch(/no interest/i);
    // Underscored identifiers only — the header's prose ("no late
    // fees") must not trip this check.
    expect(sql).not.toMatch(/interest_rate|late_fee|interest_percent/i);
  });
});

describe("Phase 16 customers — POS sale schema", () => {
  it("accepts an optional customer id and validates it as a uuid", async () => {
    const { saleSchema } = await import("@/lib/validation/sales");
    const base = {
      branchId: "123e4567-e89b-42d3-a456-426614174000",
      items: [{ medicineId: "123e4567-e89b-42d3-a456-426614174001", quantity: 1 }],
      discount: 0,
      paymentMethod: "cash",
      paidAmount: 0,
      customerName: "",
      customerPhone: "",
    };
    expect(saleSchema.safeParse({ ...base, customerId: "" }).success).toBe(true);
    expect(
      saleSchema.safeParse({
        ...base,
        customerId: "123e4567-e89b-42d3-a456-426614174002",
      }).success,
    ).toBe(true);
    expect(saleSchema.safeParse({ ...base, customerId: "not-a-uuid" }).success).toBe(false);
  });
});

describe("Phase 16 customers — permissions", () => {
  it("grants customers.manage to Owner and Manager only", () => {
    expect(canPerform("owner", "customers.manage")).toBe(true);
    expect(canPerform("manager", "customers.manage")).toBe(true);
    expect(canPerform("staff", "customers.manage")).toBe(false);
    expect(canPerform(null, "customers.manage")).toBe(false);
  });
});

describe("Phase 16 customers — search term sanitiser", () => {
  it("strips ilike-breaking characters and caps the length", () => {
    expect(sanitizeCustomerTerm("Rahim%")).toBe("Rahim");
    expect(sanitizeCustomerTerm("  0171,2345 ")).toBe("0171 2345");
    expect(sanitizeCustomerTerm("")).toBe("");
    expect(sanitizeCustomerTerm("x".repeat(200))).toHaveLength(100);
  });
});

describe("Phase 16 customers — pages exist", () => {
  it("has list, new, detail and edit pages", () => {
    for (const p of [
      "src/app/(dashboard)/customers/page.tsx",
      "src/app/(dashboard)/customers/new/page.tsx",
      "src/app/(dashboard)/customers/[id]/page.tsx",
      "src/app/(dashboard)/customers/[id]/edit/page.tsx",
    ]) {
      expect(read(p)).toContain("Phase 16");
    }
  });

  it("detail page shows total spent from completed sales only", () => {
    const page = read("src/app/(dashboard)/customers/[id]/page.tsx");
    expect(page).toContain('sale.status === "completed"');
    expect(page).toContain("totalSpent");
  });

  it("deactivate uses the bound void form action", () => {
    const page = read("src/app/(dashboard)/customers/[id]/page.tsx");
    expect(page).toContain("deactivateCustomerFormAction.bind(null, customer.id)");
  });
});
