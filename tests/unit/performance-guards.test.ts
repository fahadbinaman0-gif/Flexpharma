import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

/**
 * Guards for the 2026-12-01 speed round (user: pages load slowly,
 * medicine add hangs, search needs Enter + refresh).
 *
 * - One Auth round trip per request: getCurrentUser() is cached with
 *   React cache(), and the proxy checks session presence locally
 *   (getSession) instead of validating the token with Auth on every
 *   request. The dashboard layout still validates with getUser().
 * - Independent reads run in parallel, not one after the other.
 * - Every route group has a loading skeleton so a tap shows
 *   something instantly.
 * - The medicine form shows a real "Saving…" label while pending,
 *   never a frozen "…".
 */
const membership = readFileSync(
  path.resolve(__dirname, "../../src/lib/server/membership.ts"),
  "utf8",
);
const proxy = readFileSync(
  path.resolve(__dirname, "../../src/proxy.ts"),
  "utf8",
);
const dashboardLayout = readFileSync(
  path.resolve(__dirname, "../../src/app/(dashboard)/layout.tsx"),
  "utf8",
);
const medicineForm = readFileSync(
  path.resolve(
    __dirname,
    "../../src/components/inventory/medicine-form.tsx",
  ),
  "utf8",
);

describe("navigation speed", () => {
  it("getCurrentUser is cached per request", () => {
    expect(membership).toContain('import { cache } from "react"');
    expect(membership).toContain("export const getCurrentUser = cache(");
    expect(membership).not.toContain(
      "export async function getCurrentUser()",
    );
  });

  it("requireMembership resolves user + membership in parallel", () => {
    expect(membership).toContain("const [user, membership] = await Promise.all([");
    expect(membership).toContain("requireUser(),");
    expect(membership).toContain("getActiveMembershipForUser(),");
  });

  it("the proxy checks session presence locally, not with an Auth round trip", () => {
    expect(proxy).toContain("supabase.auth.getSession()");
    expect(proxy).not.toContain("supabase.auth.getUser()");
  });

  it("the dashboard layout fetches subscription + module access in parallel", () => {
    expect(dashboardLayout).toContain(
      "const [myProfile, subscription, overrides] = await Promise.all([",
    );
    expect(dashboardLayout).toContain("getMyProfile(),");
    expect(dashboardLayout).toContain("getMySubscription(),");
    expect(dashboardLayout).toContain("getModuleAccess(");
  });

  it("every route group has a loading skeleton", () => {
    expect(
      existsSync(
        path.resolve(__dirname, "../../src/app/(dashboard)/loading.tsx"),
      ),
    ).toBe(true);
    expect(
      existsSync(
        path.resolve(__dirname, "../../src/app/(public)/loading.tsx"),
      ),
    ).toBe(true);
    expect(
      existsSync(
        path.resolve(__dirname, "../../src/app/(auth)/loading.tsx"),
      ),
    ).toBe(true);
  });

  it("the medicine form shows Saving… while pending, never a bare …", () => {
    expect(medicineForm).toContain("t.common.saving");
    expect(medicineForm).not.toContain('isPending ? "…"');
  });
});
