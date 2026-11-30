import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * Static guard for the Phase 2 migration: the SQL that enforces tenant
 * isolation must actually be present. This does NOT prove the policies
 * work against a live database — that needs a Supabase project (see
 * README "Phase 2 setup" and the completion report). It only proves the
 * migration file shipped with the required statements.
 */
const migrationPath = path.resolve(
  __dirname,
  "../../supabase/migrations/0001_phase2_tenancy.sql",
);
const sql = readFileSync(migrationPath, "utf8");

describe("Phase 2 migration (static checks only — not a live-DB test)", () => {
  it("creates all four tenant tables", () => {
    for (const table of ["profiles", "organizations", "branches", "memberships"]) {
      expect(sql).toContain(`create table if not exists public.${table}`);
    }
  });

  it("enables RLS on every tenant table", () => {
    for (const table of ["profiles", "organizations", "branches", "memberships"]) {
      expect(sql).toContain(`alter table public.${table} enable row level security`);
    }
  });

  it("prevents duplicate memberships with a unique constraint", () => {
    expect(sql).toContain("unique (organization_id, user_id)");
  });

  it("defines the owner/manager/staff role enum", () => {
    expect(sql).toContain("create type public.app_role as enum ('owner', 'manager', 'staff')");
  });

  it("creates the onboarding RPC that inserts org + branch + owner membership", () => {
    expect(sql).toContain("create or replace function public.create_pharmacy(");
    expect(sql).toContain("security definer");
  });

  it("has a membership helper for RLS policies", () => {
    expect(sql).toContain("public.is_organization_member");
    expect(sql).toContain("public.organization_role");
  });

  it("enforces one default branch per organization", () => {
    expect(sql).toContain("idx_branches_one_default_per_org");
  });

  it("never contains a real secret or credential", () => {
    expect(sql.toLowerCase()).not.toContain("service_role");
    expect(sql).not.toMatch(/sk-[a-z0-9]/i);
  });
});
