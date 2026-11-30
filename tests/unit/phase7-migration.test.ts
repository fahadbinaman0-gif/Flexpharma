import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const migration0015 = readFileSync(
  join(__dirname, "../../supabase/migrations/0015_phase7_hardening.sql"),
  "utf8",
);
const migration0016 = readFileSync(
  join(
    __dirname,
    "../../supabase/migrations/0016_phase7_hardening_roles.sql",
  ),
  "utf8",
);

// Trigger functions are only ever invoked by triggers. They must not be
// callable directly through PostgREST, so migration 0015 revokes EXECUTE
// on all six from public. The RLS helpers are deliberately NOT revoked:
// RLS policies call them, and they only ever report the caller's own
// membership/role.
const TRIGGER_FUNCTIONS = [
  "set_updated_at",
  "handle_new_user",
  "check_batch_org_match",
  "apply_stock_movement",
  "forbid_movement_change",
  "create_trial_subscription",
];

const RLS_HELPERS = [
  "is_organization_member",
  "organization_role",
  "is_platform_admin",
];

describe("phase 7 hardening migration (0015)", () => {
  it("revokes execute on every internal trigger function", () => {
    for (const fn of TRIGGER_FUNCTIONS) {
      expect(migration0015).toContain(
        `revoke all on function public.${fn}() from public;`,
      );
    }
  });

  it("does not revoke the RLS helper functions", () => {
    for (const fn of RLS_HELPERS) {
      expect(migration0015).not.toContain(
        `revoke all on function public.${fn}`,
      );
    }
  });

  it("grants execute to nobody — no grant lines in this migration", () => {
    expect(migration0015).not.toMatch(/grant execute/i);
  });
});

describe("phase 7 hardening migration (0016)", () => {
  // 0015 alone did not work: Supabase grants EXECUTE on new functions
  // to anon/authenticated/service_role by default, so PUBLIC had to be
  // removed AND each role revoked explicitly. Verified live 2026-11-29.
  it("revokes execute on every internal trigger function from all three roles", () => {
    for (const fn of TRIGGER_FUNCTIONS) {
      expect(migration0016).toContain(
        `revoke all on function public.${fn}() from anon, authenticated, service_role;`,
      );
    }
  });

  it("does not revoke the RLS helper functions", () => {
    for (const fn of RLS_HELPERS) {
      expect(migration0016).not.toContain(
        `revoke all on function public.${fn}`,
      );
    }
  });
});
