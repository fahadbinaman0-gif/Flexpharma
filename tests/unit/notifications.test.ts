import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { shapeNotifications } from "@/lib/notifications";
import { LOCALES } from "@/lib/i18n/dictionary";

const read = (path: string) => readFileSync(path, "utf8");

describe("header notifications (owner 2026-12-17)", () => {
  it("shapes alerts: drops empty, fixed order", () => {
    const shaped = shapeNotifications([
      { kind: "subscription", count: 1, href: "/settings/subscription" },
      { kind: "dues", count: 0, href: "/debtors" },
      { kind: "lowStock", count: 18, href: "/inventory?status=attention" },
      { kind: "expiry", count: 12, href: "/inventory?status=attention" },
    ]);
    expect(shaped.map((a) => a.kind)).toEqual([
      "lowStock",
      "expiry",
      "subscription",
    ]);
  });

  it("language badge shows only EN / BN", () => {
    expect(LOCALES.map((l) => l.shortLabel)).toEqual(["EN", "BN"]);
  });

  it("bell sits in the top bar beside the profile", () => {
    const topbar = read("src/components/layout/topbar.tsx");
    expect(topbar).toContain("<NotificationBell");
    expect(topbar.indexOf("<NotificationBell")).toBeLessThan(
      topbar.indexOf("<AccountMenu"),
    );
  });

  it("bell refetches on navigation and on open, so fixed alerts clear", () => {
    const bell = read("src/components/layout/notification-bell.tsx");
    expect(bell).toContain("usePathname");
    expect(bell).toContain("[refresh, pathname]");
    expect(bell).toContain("if (!open) refresh();");
  });

  it("subscription alert goes straight to the subscription page", () => {
    const actions = read("src/lib/server/notification-actions.ts");
    expect(actions).toContain('href: "/settings/subscription"');
  });

  it("alert queries are permission-gated per module", () => {
    const actions = read("src/lib/server/notification-actions.ts");
    for (const permission of [
      "reports.view",
      "customers.manage",
      "prescriptions.manage",
      "appointments.manage",
    ]) {
      expect(actions).toContain(`can("${permission}")`);
    }
  });
});
