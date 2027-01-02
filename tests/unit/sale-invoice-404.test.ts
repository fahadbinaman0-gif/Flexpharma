import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Migration 0055 revoked column grants for cost columns
// (sale_items.unit_cost, return items' purchase_price). A
// `sale_items(*)` embed therefore fails with permission denied,
// getSale() returned null and the invoice page 404'd after every
// completed sale (owner report 2026-12-31). Embeds of those tables
// must list granted columns explicitly.
describe("sale invoice 404 guard", () => {
  it("never embeds cost-hidden tables with *", () => {
    for (const file of ["src/lib/server/sales.ts", "src/lib/server/returns.ts"]) {
      const src = readFileSync(file, "utf8");
      expect(src).not.toMatch(/sale_items\(\*/);
      expect(src).not.toMatch(/sale_return_items\(\*/);
      expect(src).not.toMatch(/purchase_return_items\(\*/);
    }
  });

  // Owner report 2026-12-31 (after the fix above went live): the
  // invoice still had a problem once, then loaded a little later.
  // getSale() returned null on ANY query error, so a transient
  // failure became a false 404. Only a genuinely missing sale
  // (PGRST116 / malformed id) may return null; other errors retry
  // and then throw to the segment error boundary.
  it("getSale never turns a transient error into not-found", () => {
    const src = readFileSync("src/lib/server/sales.ts", "utf8");
    const getSale = src.slice(
      src.indexOf("export async function getSale"),
      src.indexOf("export async function listPaymentsForSale"),
    );
    expect(getSale).toContain("PGRST116");
    expect(getSale).not.toContain("if (error || !data) return null");
    const boundary = readFileSync(
      "src/app/(dashboard)/sales/[id]/error.tsx",
      "utf8",
    );
    expect(boundary).toContain("retry");
  });
});
