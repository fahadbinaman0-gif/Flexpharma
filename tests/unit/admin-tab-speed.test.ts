import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * Developer Panel tab-to-tab speed (owner, 2026-12-19: Overview theke
 * Pharmacies/Settings gele onek somoy lage). Every tab paid fresh
 * Supabase RPC round trips; now admin reads are server-cached
 * ("seconds": client stale 30s, background revalidate 1s) behind the
 * platform-admin guard, mutations expire the tag immediately, nav
 * links prefetch their shells, and each tab has its own skeleton.
 */
const read = (relative: string) =>
  readFileSync(path.resolve(__dirname, relative), "utf8");

const platformAdmin = read("../../src/lib/server/platform-admin.ts");
const nav = read("../../src/components/admin/admin-nav.tsx");

describe("developer panel tab speed", () => {
  it("caches every admin read behind the guard", () => {
    for (const inner of [
      "fetchPlatformOverviewCached",
      "fetchPharmaciesCached",
      "fetchSubscriptionsCached",
      "fetchSubscriptionPaymentsCached",
      "fetchPlatformAuditLogCached",
      "fetchPlatformSettingsCached",
    ]) {
      expect(platformAdmin).toContain(`async function ${inner}(`);
    }
    expect(platformAdmin.match(/"use cache";/g)).toHaveLength(6);
    expect(platformAdmin.match(/cacheLife\("seconds"\)/g)).toHaveLength(6);
    expect(platformAdmin.match(/cacheTag\(ADMIN_DATA_TAG\)/g)).toHaveLength(6);
    // Guard runs before every cached fetch is returned.
    expect(
      platformAdmin.match(/await requirePlatformAdmin\(\);\n\s+return fetch/g),
    ).toHaveLength(6);
  });

  it("mutations expire the admin cache immediately", () => {
    for (const file of [
      "../../src/lib/server/subscription-actions.ts",
      "../../src/lib/server/platform-settings-actions.ts",
      "../../src/lib/server/developer-login.ts",
    ]) {
      expect(read(file)).toContain("updateTag(ADMIN_DATA_TAG)");
    }
  });

  it("nav links prefetch and each tab has its own skeleton", () => {
    expect(nav).toContain("prefetch={true}");
    for (const tab of ["pharmacies", "subscriptions", "audit"]) {
      expect(
        read(`../../src/app/(admin)/admin/${tab}/loading.tsx`),
      ).toContain("AdminListLoading");
    }
    expect(read("../../src/app/(admin)/admin/settings/loading.tsx")).toContain(
      "AdminSettingsLoading",
    );
  });
});
