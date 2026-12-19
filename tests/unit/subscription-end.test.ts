import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * Guards for the per-pharmacy subscription end-date control (migration
 * 0030, user decision 2026-12-01): the platform admin can extend or
 * shorten ONE pharmacy's subscription from the Developer Panel, and
 * the two duration settings finally do what the Settings page says.
 * This does not prove the live behaviour — that needs the live check —
 * it only proves the pieces shipped.
 */
const migration = readFileSync(
  path.resolve(
    __dirname,
    "../../supabase/migrations/0030_subscription_end_date.sql",
  ),
  "utf8",
);
const subscriptionActions = readFileSync(
  path.resolve(__dirname, "../../src/lib/server/subscription-actions.ts"),
  "utf8",
);
const subscriptionsPage =
  readFileSync(
    path.resolve(
      __dirname,
      "../../src/app/(admin)/admin/subscriptions/page.tsx",
    ),
    "utf8",
  ) +
  readFileSync(
    path.resolve(
      __dirname,
      "../../src/components/admin/admin-subscriptions.tsx",
    ),
    "utf8",
  );
const endDateField = readFileSync(
  path.resolve(__dirname, "../../src/components/admin/end-date-field.tsx"),
  "utf8",
);
const databaseTypes = readFileSync(
  path.resolve(__dirname, "../../src/lib/supabase/database.types.ts"),
  "utf8",
);

describe("Subscription end date (migration 0030)", () => {
  it("set_subscription_end is admin-only and trial/active-only", () => {
    expect(migration).toContain(
      "create or replace function public.set_subscription_end(",
    );
    expect(migration).toContain("is_platform_admin()");
    expect(migration).toContain(
      "Only a trial or active subscription can be changed",
    );
    expect(migration).toContain("Subscription not found");
    expect(migration).toContain("log_platform_audit(");
    expect(migration).toContain("'subscription_end_changed'");
  });

  it("the end is 23:59:59 Dhaka time on the chosen day, not midnight", () => {
    expect(migration).toContain("23:59:59");
    expect(migration).toContain("at time zone 'Asia/Dhaka'");
    // Trial rows move trial_ends_at, paid rows move current_period_end.
    expect(migration).toContain("trial_ends_at = v_new_end");
    expect(migration).toContain("current_period_end = v_new_end");
  });

  it("verify and the trial trigger read the platform settings (no hardcoded days)", () => {
    // Before 0030 both durations were hardcoded (14 / 30 days) while
    // the Settings page claimed the settings controlled them.
    expect(migration).toContain("key = 'subscription_period_days'");
    expect(migration).toContain("key = 'trial_days'");
    expect(migration).not.toContain("interval '30 days'");
    expect(migration).not.toContain("interval '14 days'");
  });

  it("catalog RPCs get explicit per-role revokes (migration 0016 pattern)", () => {
    for (const fn of [
      "catalog_stats()",
      "search_catalog_smart(text, text, integer)",
      "norm_search_text(text)",
    ]) {
      expect(migration).toContain(
        `revoke all on function public.${fn} from anon, authenticated, service_role`,
      );
    }
    expect(migration).toContain(
      "grant execute on function public.catalog_stats() to authenticated",
    );
    expect(migration).toContain(
      "grant execute on function public.search_catalog_smart(text, text, integer) to authenticated",
    );
    // norm_search_text is only used inside SECURITY DEFINER code and
    // generated columns — it must have no grant at all.
    expect(migration).not.toContain(
      "grant execute on function public.norm_search_text",
    );
  });

  it("the new RPC is in database.types.ts so supabase.rpc() typechecks", () => {
    expect(databaseTypes).toContain("set_subscription_end");
    expect(databaseTypes).toContain("p_new_end_date: string");
  });

  it("the server action gates on platform admin and calls the RPC", () => {
    expect(subscriptionActions).toContain("setSubscriptionEndAction");
    expect(subscriptionActions).toContain("setSubscriptionEndFormAction");
    expect(subscriptionActions).toContain("requirePlatformAdmin()");
    expect(subscriptionActions).toContain('supabase.rpc("set_subscription_end"');
    expect(subscriptionActions).toContain(
      'revalidatePath("/admin/subscriptions")',
    );
    // A form's action prop must be the void wrapper, never an inline
    // async function (the form-action rule).
    expect(subscriptionActions).toContain("Promise<void>");
  });

  it("the subscriptions page has a per-row end-date form (trial/active only)", () => {
    expect(subscriptionsPage).toContain("setSubscriptionEndFormAction");
    // Day / Month / Year dropdowns, not the native date input (US
    // mm/dd/yyyy on the admin's phone) — the hidden input still carries
    // the completed YYYY-MM-DD value under the same name.
    expect(subscriptionsPage).toContain("EndDateField");
    expect(subscriptionsPage).not.toContain('type="date"');
    expect(subscriptionsPage).toContain('name="newEndDate"');
    expect(subscriptionsPage).toContain("toDhakaDateInput");
    expect(subscriptionsPage).toContain("Asia/Dhaka");
    expect(subscriptionsPage).toContain(
      'row.status === "trial" || row.status === "active"',
    );
  });
});

describe("EndDateField (Day / Month / Year order)", () => {
  it("renders three dropdowns in Day, Month, Year order with a hidden YYYY-MM-DD input", () => {
    const dayAt = endDateField.indexOf("— day");
    const monthAt = endDateField.indexOf("— month");
    const yearAt = endDateField.indexOf("— year");
    expect(dayAt).toBeGreaterThan(-1);
    expect(monthAt).toBeGreaterThan(dayAt);
    expect(yearAt).toBeGreaterThan(monthAt);
    expect(endDateField).toContain('type="hidden"');
    expect(endDateField).toContain('name={name}');
  });

  it("keeps half-picked parts in local state via dobPick (no snap-back)", () => {
    expect(endDateField).toContain("dobPick");
    expect(endDateField).toContain("parseDateParts(defaultValue)");
    expect(endDateField).not.toContain('type="date"');
  });
});
