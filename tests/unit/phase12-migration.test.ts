import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * Static guard for the Phase 12 migration: the SQL that creates the
 * set_default_branch RPC must actually be present. This does NOT prove
 * the function works against a live database — that needs the migration
 * run in Supabase plus a live test. It only proves the migration file
 * shipped with the required statements.
 */
const migrationPath = path.resolve(
  __dirname,
  "../../supabase/migrations/0018_phase12_branches.sql",
);
const sql = readFileSync(migrationPath, "utf8");

const branchActions = readFileSync(
  path.resolve(__dirname, "../../src/lib/server/branch-actions.ts"),
  "utf8",
);

describe("Phase 12 migration 0018 (static checks only — not a live-DB test)", () => {
  it("defines set_default_branch with an owner/manager gate and org check", () => {
    expect(sql).toContain("function public.set_default_branch(p_branch_id uuid)");
    expect(sql).toContain("security definer");
    expect(sql).toContain("Branch not found in your pharmacy.");
    expect(sql).toContain(
      "organization_role(v_organization_id) not in ('owner', 'manager')",
    );
    expect(sql).toContain("forbidden: owner or manager only");
  });

  it("clears the old default before setting the new one, in one function", () => {
    const clearIndex = sql.indexOf("set is_default = false");
    const setIndex = sql.indexOf("set is_default = true");
    expect(clearIndex).toBeGreaterThan(-1);
    expect(setIndex).toBeGreaterThan(-1);
    expect(clearIndex).toBeLessThan(setIndex);
    expect(sql).toContain("where organization_id = v_organization_id and is_default");
    expect(sql).toContain("where id = p_branch_id");
  });

  it("revokes the RPC from public and grants it to authenticated", () => {
    expect(sql).toContain(
      "revoke all on function public.set_default_branch(uuid) from public;",
    );
    expect(sql).toContain(
      "grant execute on function public.set_default_branch(uuid) to authenticated;",
    );
    expect(sql).not.toMatch(/revoke .* from authenticated/);
  });

  it("contains no service-role key or secret", () => {
    expect(sql.toLowerCase()).not.toContain("service_role");
    expect(sql).not.toContain("SUPABASE_SERVICE_ROLE_KEY");
  });
});

describe("Phase 12 branch actions (static checks)", () => {
  it("gates creation and default-switch on inventory.manage and enforces the plan limit", () => {
    expect(branchActions).toContain('requirePermission("inventory.manage")');
    expect(branchActions).toContain("checkBranchLimit()");
    expect(branchActions).toContain("limits.maxBranches");
    expect(branchActions).toContain('fail("planLimitBranches"');
    expect(branchActions).toContain('supabase.rpc("set_default_branch"');
    // New branches are never created as the default.
    expect(branchActions).toContain("is_default: false");
    // No organization_id, branch count or limit ever comes from the form.
    expect(branchActions).not.toContain('formData.get("organization');
  });
});
