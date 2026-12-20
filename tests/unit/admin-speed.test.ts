import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * Developer Panel speed (owner, 2026-12-19: "slow kaj kore, fast
 * koro"). The layout guard plus every data helper used to repeat the
 * platform-admin check (and the developer-credential RPC) once per
 * helper — one overview load paid it ~7 times, each a database
 * round trip before the real query could start.
 */
const read = (relative: string) =>
  readFileSync(path.resolve(__dirname, relative), "utf8");

const platformAdmin = read("../../src/lib/server/platform-admin.ts");
const developerSession = read("../../src/lib/server/developer-session.ts");
const layout = read("../../src/app/(admin)/layout.tsx");
const settings = read("../../src/app/(admin)/admin/settings/page.tsx");

describe("developer panel speed", () => {
  it("dedupes the admin guard and data helpers per request", () => {
    for (const name of [
      "isPlatformAdmin",
      "requirePlatformAdmin",
      "getPlatformOverview",
      "listPharmacies",
      "listSubscriptions",
      "listSubscriptionPayments",
      "listPlatformAuditLog",
      "listPlatformSettings",
    ]) {
      expect(platformAdmin).toContain(`export const ${name} = cache(`);
    }
    expect(developerSession).toContain(
      "export const getDeveloperCredential = cache(",
    );
    expect(developerSession).toContain(
      "export const hasDeveloperSession = cache(",
    );
  });

  it("streams the pending-payment badge instead of blocking the shell", () => {
    expect(layout).toContain("<Suspense");
    expect(layout).toContain("AdminNavWithBadge");
  });

  it("fetches settings and the developer credential in parallel", () => {
    expect(settings).toContain("await Promise.all([");
  });
});
