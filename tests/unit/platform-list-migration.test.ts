import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * Static guard for the Developer Panel Step 3 migration: the SQL that
 * produces the pharmacy list must actually be present. This does NOT
 * prove the function works against a live database — that needs the
 * migration run in Supabase plus a live admin sign-in test. It only
 * proves the migration file shipped with the required statements.
 */
const migrationPath = path.resolve(
  __dirname,
  "../../supabase/migrations/0004_list_pharmacies.sql",
);
const sql = readFileSync(migrationPath, "utf8");

describe("Developer Panel migration 0004 (static checks only — not a live-DB test)", () => {
  it("defines list_pharmacies as a SECURITY DEFINER function", () => {
    expect(sql).toContain(
      "create or replace function public.list_pharmacies()",
    );
    expect(sql).toContain("security definer");
  });

  it("checks is_platform_admin inside the function and refuses others", () => {
    expect(sql).toContain("public.is_platform_admin()");
    expect(sql).toContain("raise exception 'forbidden: platform admin only'");
  });

  it("returns pharmacy, owner and size fields", () => {
    for (const field of [
      "organization_id",
      "pharmacy_name",
      "owner_name",
      "owner_email",
      "branch_count",
      "member_count",
    ]) {
      expect(sql).toContain(field);
    }
    expect(sql).toContain("from public.organizations");
    expect(sql).toContain("left join auth.users");
  });

  it("grants the function only to authenticated users", () => {
    expect(sql).toContain(
      "grant execute on function public.list_pharmacies() to authenticated",
    );
    expect(sql).toContain(
      "revoke all on function public.list_pharmacies() from public",
    );
  });

  it("invents no plan or subscription status", () => {
    // The migration's comments say plan/status deliberately do not
    // exist yet — the check is for code that would compute one.
    expect(sql).not.toContain("plan_name");
    expect(sql).not.toContain("subscription_status");
    expect(sql).not.toContain("total_revenue");
  });

  it("never contains a real secret or credential", () => {
    expect(sql.toLowerCase()).not.toContain("service_role");
    expect(sql).not.toMatch(/sk-[a-z0-9]/i);
  });
});
