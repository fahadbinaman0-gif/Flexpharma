import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  accountNameSchema,
  pharmacyProfileSchema,
} from "@/lib/validation/settings";

/**
 * Static guard for the Settings page: the profile/account validation
 * must enforce the Bangladesh phone rule and the name lengths, and
 * the actions must gate on the Owner-only permission and use the RLS
 * policies that already exist (migration 0001) — no new migration
 * was needed for this work. This does NOT prove anything against a
 * live database — that needs the live click-through.
 */
const settingsActions = readFileSync(
  path.resolve(__dirname, "../../src/lib/server/settings-actions.ts"),
  "utf8",
);
const settingsPage = readFileSync(
  path.resolve(__dirname, "../../src/app/(dashboard)/settings/page.tsx"),
  "utf8",
);
const migration0001 = readFileSync(
  path.resolve(
    __dirname,
    "../../supabase/migrations/0001_phase2_tenancy.sql",
  ),
  "utf8",
);

describe("Settings — validation", () => {
  it("accepts a valid pharmacy profile", () => {
    expect(
      pharmacyProfileSchema.safeParse({
        pharmacyName: "Faiyans pharmacy",
        phone: "01833444710",
        address: "Titas, Cumilla",
      }).success,
    ).toBe(true);
  });

  it("refuses a bad phone number and a short name or address", () => {
    expect(
      pharmacyProfileSchema.safeParse({
        pharmacyName: "F",
        phone: "01833444710",
        address: "Titas, Cumilla",
      }).success,
    ).toBe(false);
    expect(
      pharmacyProfileSchema.safeParse({
        pharmacyName: "Faiyans pharmacy",
        phone: "12345",
        address: "Titas, Cumilla",
      }).success,
    ).toBe(false);
    expect(
      pharmacyProfileSchema.safeParse({
        pharmacyName: "Faiyans pharmacy",
        phone: "01833444710",
        address: "Cum",
      }).success,
    ).toBe(false);
  });

  it("accepts a +880 phone and a valid display name", () => {
    expect(
      pharmacyProfileSchema.safeParse({
        pharmacyName: "Faiyans pharmacy",
        phone: "+8801833444710",
        address: "Titas, Cumilla",
      }).success,
    ).toBe(true);
    expect(accountNameSchema.safeParse({ fullName: "Fahad" }).success).toBe(
      true,
    );
    expect(accountNameSchema.safeParse({ fullName: "F" }).success).toBe(false);
  });
});

describe("Settings — actions and page", () => {
  it("both actions gate on the Owner-only settings permission", () => {
    expect(settingsActions).toContain(
      'requirePermission("settings.manage")',
    );
    expect(settingsActions).toContain("updatePharmacyProfileAction");
    expect(settingsActions).toContain("updateMyNameAction");
  });

  it("the profile update writes only the caller's own organization", () => {
    expect(settingsActions).toContain('.from("organizations")');
    expect(settingsActions).toContain('.eq("id", organization.id)');
    expect(settingsActions).not.toContain("organization_id");
  });

  it("no new migration: the RLS update policies already exist in 0001", () => {
    expect(migration0001).toContain('"organizations_update_owner"');
    expect(migration0001).toContain('"profiles_update_own"');
  });

  it("the page renders profile, account, preferences, subscription and manage sections", () => {
    expect(settingsPage).toContain("PharmacyProfileForm");
    expect(settingsPage).toContain("AccountForm");
    expect(settingsPage).toContain("LanguageToggle");
    expect(settingsPage).toContain("SubscriptionSection");
    expect(settingsPage).toContain('href: "/branches"');
    expect(settingsPage).toContain('href: "/staff"');
    expect(settingsPage).toContain('href: "/medicines"');
  });
});
