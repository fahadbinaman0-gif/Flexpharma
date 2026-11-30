import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * Static guard for the Developer Panel Step 1 migration: the SQL that
 * gates the platform-admin area must actually be present. This does NOT
 * prove the policies work against a live database — that needs the
 * migration run in Supabase plus a live sign-in test. It only proves
 * the migration file shipped with the required statements.
 */
const migrationPath = path.resolve(
  __dirname,
  "../../supabase/migrations/0002_platform_admin.sql",
);
const sql = readFileSync(migrationPath, "utf8");

describe("Developer Panel migration 0002 (static checks only — not a live-DB test)", () => {
  it("creates the platform_admins table with one row per admin", () => {
    expect(sql).toContain("create table if not exists public.platform_admins");
    expect(sql).toContain("user_id uuid not null unique");
  });

  it("enables RLS on platform_admins", () => {
    expect(sql).toContain(
      "alter table public.platform_admins enable row level security",
    );
  });

  it("defines the is_platform_admin RLS helper as SECURITY DEFINER", () => {
    expect(sql).toContain(
      "create or replace function public.is_platform_admin()",
    );
    expect(sql).toContain("security definer");
  });

  it("lets only existing admins select, insert, or delete admin rows", () => {
    for (const policy of [
      "platform_admins_select_admin",
      "platform_admins_insert_admin",
      "platform_admins_delete_admin",
    ]) {
      expect(sql).toContain(policy);
    }
    expect(sql).toContain("public.is_platform_admin()");
  });

  it("has no public claim-admin endpoint and no cross-tenant grant", () => {
    // The migration's comments say there is deliberately NO claim
    // endpoint — the check is for code that would create one.
    expect(sql).not.toContain("claim_platform_admin");
    expect(sql).not.toMatch(/create\s+or\s+replace\s+function\s+public\.claim/i);
    expect(sql).not.toContain("grant select on public.organizations");
    expect(sql).not.toContain("grant select on public.memberships");
  });

  it("never contains a real secret or credential", () => {
    expect(sql.toLowerCase()).not.toContain("service_role");
    expect(sql).not.toMatch(/sk-[a-z0-9]/i);
  });
});
