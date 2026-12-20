import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * Developer Panel top nav (owner, 2026-12-19): all five tabs visible
 * on a phone in one segmented bar — no sideways scrolling, nothing
 * cut off — with a pending-payment badge on Subscriptions.
 */
const read = (relative: string) =>
  readFileSync(path.resolve(__dirname, relative), "utf8");

const nav = read("../../src/components/admin/admin-nav.tsx");
const layout = read("../../src/app/(admin)/layout.tsx");

describe("admin top nav", () => {
  it("shows all five tabs in one phone-width grid, never scrolling sideways", () => {
    expect(nav).toContain("grid grid-cols-5");
    expect(nav).not.toContain("overflow-x-auto");
    for (const href of [
      "/admin",
      "/admin/pharmacies",
      "/admin/subscriptions",
      "/admin/audit",
      "/admin/settings",
    ]) {
      expect(nav).toContain(`href: "${href}"`);
    }
  });

  it("uses short phone labels and full desktop labels", () => {
    expect(nav).toContain('shortLabel: "Plans"');
    expect(nav).toContain('label: "Subscriptions"');
    expect(nav).toContain("sm:hidden");
    expect(nav).toContain("hidden truncate sm:inline");
  });

  it("badges pending payments on the Subscriptions tab only", () => {
    expect(nav).toContain('item.href === "/admin/subscriptions"');
    expect(nav).toContain("pendingPayments > 0");
    expect(layout).toContain('listSubscriptionPayments("pending")');
    expect(layout).toContain("<AdminNav pendingPayments={pendingPayments} />");
  });

  it("keeps the platform-admin gate and header identity", () => {
    expect(layout).toContain("requirePlatformAdmin()");
    expect(layout).toContain("Developer Panel");
    expect(layout).toContain("shrink-0");
  });
});
