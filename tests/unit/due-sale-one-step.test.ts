import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");

describe("due sale one-step fast (owner 2026-12-19)", () => {
  it("counter sends due customer details with the sale, one request", () => {
    const pos = read("src/components/sales/pos-screen.tsx");
    expect(pos).not.toContain("createOrReuseDueCustomerAction");
    expect(pos).toContain('formData.set("dueCustomerName"');
    expect(pos).toContain('formData.set("dueCustomerPhone"');
    expect(pos).toContain('formData.set("dueCustomerAddress"');
  });

  it("server checks customers.manage in the same parallel check round", () => {
    const src = read("src/lib/server/sale-actions.ts");
    expect(src).toContain('requirePermission("pos.sell")');
    expect(src).toContain('requirePermission("customers.manage")');
    expect(src).toContain("requireUsableSubscription()");
    expect(src).toContain("dueCustomerSchema.safeParse");
    expect(src).toContain(
      "You cannot add a new due customer — ask the owner, or pick an existing customer.",
    );
  });

  it("one transaction RPC first, same-request fallback before migration", () => {
    const src = read("src/lib/server/sale-actions.ts");
    expect(src).toContain('rpc(\n      "create_sale_with_due_customer"');
    // Fallback: save/reuse by phone, then the normal create_sale.
    expect(src).toContain("saveDueCustomer(ctx.organization.id, dueParsed.data)");
    expect(src.match(/rpc\("create_sale",/g)).toHaveLength(1);
    // Idempotency key is shared by both paths.
    expect(src).toContain("p_idempotency_key: idempotencyKey");
  });

  it("offline sync rides the same one-step path", () => {
    const sync = read("src/lib/offline/sync.ts");
    expect(sync).not.toContain("createOrReuseDueCustomerAction");
    expect(sync).toContain("newDueCustomer:");
  });

  it("migration 0052: owner/manager, phone reuse, credit, grants", () => {
    const sql = read("supabase/migrations/0052_due_sale_one_step.sql");
    expect(sql).toContain("create or replace function public.create_sale_with_due_customer");
    expect(sql).toContain("v_role not in ('owner', 'manager')");
    expect(sql).toContain("customer_type = 'credit'");
    expect(sql).toContain("public.create_sale(");
    expect(sql).toContain("revoke all on function public.create_sale_with_due_customer");
    expect(sql).toContain("grant execute on function public.create_sale_with_due_customer");
    expect(sql).toContain("to authenticated;");
  });

  it("due customer core reuses by phone, never duplicates", () => {
    const core = read("src/lib/server/due-customer.ts");
    expect(core).toContain("sameBdPhone(row.phone, parsed.data.phone)");
    expect(core).toContain('customer_type: "credit"');
  });
});
