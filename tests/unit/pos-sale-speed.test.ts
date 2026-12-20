import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");

describe("POS sale speed (owner 2026-12-19)", () => {
  it("membership, module access and subscription are per-request cached", () => {
    expect(read("src/lib/server/membership.ts")).toContain(
      "export const getMemberships = cache(",
    );
    expect(read("src/lib/server/module-access.ts")).toContain(
      "export const getModuleAccess = cache(",
    );
    expect(read("src/lib/server/subscriptions.ts")).toContain(
      "export const getMySubscription = cache(",
    );
  });

  it("sale checks run in parallel before the single create_sale RPC", () => {
    const src = read("src/lib/server/sale-actions.ts");
    expect(src).toContain("await Promise.all([");
    expect(src).toContain('requirePermission("pos.sell")');
    expect(src).toContain("requireUsableSubscription()");
    expect(src).toContain("verifyBranchOwnership(parsed.data.branchId)");
    expect(src.match(/rpc\("create_sale"/g)).toHaveLength(1);
  });
});
