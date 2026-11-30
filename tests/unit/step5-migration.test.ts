import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * Static guard for the Step 5 migration: the SQL that creates the
 * audit log and platform settings and rewrites the trial/verify
 * functions must actually be present. This does NOT prove the tables
 * or functions work against a live database — that needs the
 * migration run in Supabase plus a live test.
 */
const migrationPath = path.resolve(
  __dirname,
  "../../supabase/migrations/0010_step5_audit_settings.sql",
);
const sql = readFileSync(migrationPath, "utf8");

describe("Step 5 migration 0010 (static checks only — not a live-DB test)", () => {
  it("creates platform_settings and platform_audit_log", () => {
    expect(sql).toContain("create table if not exists public.platform_settings");
    expect(sql).toContain("create table if not exists public.platform_audit_log");
  });

  it("seeds trial_days 14 and subscription_period_days 30", () => {
    expect(sql).toContain("('trial_days', '14'::jsonb)");
    expect(sql).toContain("('subscription_period_days', '30'::jsonb)");
  });

  it("enables RLS on both tables with admin-only selects", () => {
    expect(sql).toContain(
      "alter table public.platform_settings enable row level security",
    );
    expect(sql).toContain(
      "alter table public.platform_audit_log enable row level security",
    );
    expect(sql).toContain('"platform_settings_select_admin"');
    expect(sql).toContain('"platform_audit_log_select_admin"');
  });

  it("defines log_platform_audit, list_platform_audit_log, list_platform_settings and update_platform_setting as SECURITY DEFINER", () => {
    for (const fn of [
      "log_platform_audit",
      "list_platform_audit_log",
      "list_platform_settings",
      "update_platform_setting",
    ]) {
      expect(sql).toContain(`function public.${fn}(`);
    }
    expect(sql.match(/security definer/g)?.length).toBeGreaterThanOrEqual(4);
  });

  it("casts auth.users.email to text in the audit list (varchar 255 lesson)", () => {
    expect(sql).toContain("u.email::text");
  });

  it("caps the audit list at 200 rows and orders newest first", () => {
    expect(sql).toContain("order by a.created_at desc");
    expect(sql).toContain("least(coalesce(p_limit, 100), 200)");
  });

  it("accepts only the two known settings, with ranges", () => {
    expect(sql).toContain("if p_key = 'trial_days' then");
    expect(sql).toContain("elsif p_key = 'subscription_period_days' then");
    expect(sql).toContain("Trial days must be between 1 and 90");
    expect(sql).toContain("Subscription period must be between 1 and 365 days");
    expect(sql).toContain("Unknown platform setting");
  });

  it("writes setting changes to the audit log", () => {
    expect(sql).toContain("'platform_setting.updated'");
  });

  it("rewrites the trial trigger and verify to read the settings", () => {
    expect(sql).toContain("key = 'trial_days'");
    expect(sql).toContain("key = 'subscription_period_days'");
    expect(sql).toContain("make_interval(days => v_trial_days)");
    expect(sql).toContain("make_interval(days => v_period_days)");
  });

  it("logs every verify and reject of a subscription payment", () => {
    expect(sql).toContain("'subscription_payment.verified'");
    expect(sql).toContain("'subscription_payment.rejected'");
  });

  it("never contains a real secret or credential", () => {
    expect(sql.toLowerCase()).not.toContain("service_role");
    expect(sql).not.toMatch(/sk-[a-z0-9]/i);
  });
});
