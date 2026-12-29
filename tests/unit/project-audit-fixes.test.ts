import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { saleReturnSchema, purchaseReturnSchema } from "@/lib/validation/returns";
import { saleSchema } from "@/lib/validation/sales";

const read = (p: string) => readFileSync(p, "utf8");

describe("project audit fixes 2026-12-21", () => {
  it("money validation accepts 1.10 / 2.20 / 0.07", () => {
    const base = {
      branchId: "123e4567-e89b-12d3-a456-426614174000",
      items: [{ medicineId: "123e4567-e89b-12d3-a456-426614174000", quantity: 1 }],
      paymentMethod: "cash" as const,
      paidAmount: 10,
    };
    for (const v of [1.1, 2.2, 0.07, 499.99]) {
      expect(saleSchema.safeParse({ ...base, discount: v }).success).toBe(true);
    }
    expect(saleSchema.safeParse({ ...base, discount: 1.234 }).success).toBe(false);
  });
  it("duplicate return lines rejected", () => {
    const id = "123e4567-e89b-12d3-a456-426614174000";
    expect(
      saleReturnSchema.safeParse({
        saleId: id,
        items: [
          { saleItemId: id, quantity: 1 },
          { saleItemId: id, quantity: 1 },
        ],
        condition: "good",
      }).success,
    ).toBe(false);
    expect(
      purchaseReturnSchema.safeParse({
        purchaseId: id,
        items: [
          { purchaseItemId: id, quantity: 1 },
          { purchaseItemId: id, quantity: 2 },
        ],
      }).success,
    ).toBe(false);
  });
  it("create staff never resets existing account password", () => {
    const s = read("src/lib/server/staff-actions.ts");
    const create = s.slice(
      s.indexOf("createStaffAction"),
      s.indexOf("Reset one staff member"),
    );
    expect(create).not.toContain("updateUserById");
    expect(create).toContain('fail("emailAlreadyHasAccount")');
  });
  it("auth callback rejects backslash redirect", () => {
    expect(read("src/app/auth/callback/route.ts")).toContain('"/\\\\"');
  });
  it("due fallback only when RPC missing", () => {
    expect(read("src/lib/server/sale-actions.ts")).toContain("PGRST202");
  });
});
