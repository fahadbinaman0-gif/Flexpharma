import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * Static guard for the Developer Panel Step 2 migration: the SQL that
 * produces the platform overview must actually be present. This does NOT
 * prove the function works against a live database — that needs the
 * migration run in Supabase plus a live admin sign-in test. It only
 * proves the migration file shipped with the required statements.
 */
const migrationPath = path.resolve(
  __dirname,
  "../../supabase/migrations/0003_platform_overview.sql",
);
const sql = readFileSync(migrationPath, "utf8");

describe("Developer Panel migration 0003 (static checks only — not a live-DB test)", () => {
  it("defines platform_overview as a SECURITY DEFINER function", () => {
    expect(sql).toContain(
      "create or replace function public.platform_overview()",
    );
    expect(sql).toContain("security definer");
  });

  it("checks is_platform_admin inside the function and refuses others", () => {
    expect(sql).toContain("public.is_platform_admin()");
    expect(sql).toContain("raise exception 'forbidden: platform admin only'");
  });

  it("counts pharmacies, branches, users and memberships", () => {
    expect(sql).toContain("total_pharmacies");
    expect(sql).toContain("total_branches");
    expect(sql).toContain("total_users");
    expect(sql).toContain("total_memberships");
    expect(sql).toContain("from public.organizations");
    expect(sql).toContain("from auth.users");
  });

  it("grants the function only to authenticated users", () => {
    expect(sql).toContain(
      "grant execute on function public.platform_overview() to authenticated",
    );
    expect(sql).toContain(
      "revoke all on function public.platform_overview() from public",
    );
  });

  it("invents no subscription or revenue totals", () => {
    // The migration's comments say there are deliberately NO subscription
    // or revenue totals yet — the check is for code that would compute one.
    expect(sql).not.toContain("total_subscriptions");
    expect(sql).not.toContain("total_revenue");
    expect(sql).not.toContain("active_subscriptions");
    expect(sql).not.toMatch(/sum\s*\(/i);
  });

  it("never contains a real secret or credential", () => {
    expect(sql.toLowerCase()).not.toContain("service_role");
    expect(sql).not.toMatch(/sk-[a-z0-9]/i);
  });
});
