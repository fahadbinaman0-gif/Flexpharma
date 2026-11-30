import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * Static guard for the Step 4 migration: the SQL that creates the
 * subscription tables, the trial trigger and the verify RPC must
 * actually be present. This does NOT prove they work against a live
 * database — that needs the migration run in Supabase plus a live
 * test. It only proves the migration file shipped with the required
 * statements.
 */
const migrationPath = path.resolve(
  __dirname,
  "../../supabase/migrations/0007_step4_subscriptions.sql",
);
const sql = readFileSync(migrationPath, "utf8");

describe("Step 4 migration 0007 (static checks only — not a live-DB test)", () => {
  it("creates subscriptions and subscription_payments", () => {
    expect(sql).toContain("create table if not exists public.subscriptions");
    expect(sql).toContain("create table if not exists public.subscription_payments");
  });

  it("enables RLS on both tables", () => {
    expect(sql).toContain("alter table public.subscriptions enable row level security");
    expect(sql).toContain("alter table public.subscription_payments enable row level security");
  });

  it("starts every new pharmacy on a 14-day trial automatically", () => {
    expect(sql).toContain("create_trial_subscription");
    expect(sql).toContain("interval '14 days'");
    expect(sql).toContain("after insert on public.organizations");
  });

  it("activates a verified payment for 30 days", () => {
    expect(sql).toContain("interval '30 days'");
    expect(sql).toContain("status = 'active'");
  });

  it("blocks the same transaction ID twice per pharmacy", () => {
    expect(sql).toContain("unique (organization_id, trx_id)");
  });

  it("defines submit, list and verify RPCs as SECURITY DEFINER with admin gates", () => {
    for (const fn of [
      "submit_subscription_payment",
      "list_subscriptions",
      "list_subscription_payments",
      "verify_subscription_payment",
    ]) {
      expect(sql).toContain(`function public.${fn}(`);
    }
    expect(sql).toContain("is_platform_admin()");
    expect(sql).toContain("forbidden: platform admin only");
  });

  it("refuses to verify a payment that is no longer pending", () => {
    expect(sql).toContain("Only a pending payment can be verified");
  });

  it("contains no interest, late fee or automatic charging logic", () => {
    // Strip SQL comments: the header comment itself states that there
    // is no interest or late fee, so check the executable statements.
    const code = sql
      .split("\n")
      .filter((line) => !line.trim().startsWith("--"))
      .join("\n")
      .toLowerCase();
    expect(code).not.toContain("interest");
    expect(code).not.toContain("late_fee");
    expect(code).not.toContain("late fee");
  });

  it("never contains a real secret or credential", () => {
    expect(sql.toLowerCase()).not.toContain("service_role");
    expect(sql).not.toMatch(/sk-[a-z0-9]/i);
  });
});
