import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * Guards for the Developer Panel refresh (user: "aro digital chai",
 * 2026-12-02): a modern digital overview with real numbers, an admin
 * nav that shows where you are, and plan/status visible on the
 * Pharmacies page. No migration — every number comes from the RPCs
 * that already existed. This does not prove the live rendering — that
 * needs the live check — it only proves the pieces shipped.
 */
const adminHomePage = readFileSync(
  path.resolve(__dirname, "../../src/app/(admin)/admin/page.tsx"),
  "utf8",
);
const adminHome =
  adminHomePage +
  readFileSync(
    path.resolve(__dirname, "../../src/components/admin/admin-overview.tsx"),
    "utf8",
  );
const adminNav = readFileSync(
  path.resolve(__dirname, "../../src/components/admin/admin-nav.tsx"),
  "utf8",
);
const adminLayout = readFileSync(
  path.resolve(__dirname, "../../src/app/(admin)/layout.tsx"),
  "utf8",
);
const pharmaciesPage =
  readFileSync(
    path.resolve(
      __dirname,
      "../../src/app/(admin)/admin/pharmacies/page.tsx",
    ),
    "utf8",
  ) +
  readFileSync(
    path.resolve(
      __dirname,
      "../../src/components/admin/admin-pharmacy-list.tsx",
    ),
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
const platformAdmin = readFileSync(
  path.resolve(__dirname, "../../src/lib/server/platform-admin.ts"),
  "utf8",
);

describe("Developer Panel refresh (digital overview)", () => {
  it("overview shows real business numbers, not the old generic totals", () => {
    expect(adminHome).toContain("listSubscriptions()");
    expect(adminHome).toContain("listSubscriptionPayments()");
    expect(adminHome).toContain("trialCount");
    expect(adminHome).toContain("activeCount");
    expect(adminHome).toContain("verifiedRevenue");
    expect(adminHome).toContain("trialsEndingSoon");
    // No invented numbers: revenue is summed from verified payments.
    expect(adminHome).toContain("verifiedRevenue");
    expect(adminHome).toContain("Needs attention");
    expect(adminHome).toContain("Trials ending in 7 days");
    expect(adminHome).toContain("listTrialsEndingSoon(subscriptions)");
    // Date.now() lives in the server function, not in the component
    // render (the linter forbids impure calls during render).
    expect(adminHomePage).not.toContain("Date.now()");
    expect(platformAdmin).toContain("listTrialsEndingSoon");
    expect(platformAdmin).toContain("days = 7");
    // The old plain totals are gone from the overview.
    expect(adminHome).not.toContain("total_branches");
    expect(adminHome).not.toContain("total_memberships");
  });

  it("overview fetches fast: no duplicate round trips", () => {
    // Speed fix (user: cards felt slow, 2026-12-02). The overview
    // used to call list_subscriptions() twice (once directly, once
    // inside listTrialsEndingSoon) and list_subscription_payments()
    // twice (pending + verified). Now: one subscriptions call, one
    // payments call split by status in the page.
    expect((adminHomePage.match(/listSubscriptions\(\)/g) ?? []).length).toBe(1);
    expect(
      (adminHomePage.match(/listSubscriptionPayments\(\)/g) ?? []).length,
    ).toBe(1);
    expect(adminHome).toContain('p.status === "pending"');
    expect(adminHome).toContain('p.status === "verified"');
    // A tap shows an instant skeleton instead of sitting on the old
    // page while the next one loads.
    const adminLoading = readFileSync(
      path.resolve(__dirname, "../../src/app/(admin)/loading.tsx"),
      "utf8",
    );
    expect(adminLoading).toContain("animate-pulse");
    expect(adminLoading).toContain("rounded-2xl");
  });

  it("overview stat cards carry icons", () => {
    for (const icon of [
      "Store",
      "Hourglass",
      "BadgeCheck",
      "Clock",
      "Banknote",
      "Users",
    ]) {
      expect(adminHome).toContain(icon);
    }
  });

  it("admin nav marks the current page and uses icons", () => {
    expect(adminNav).toContain('"use client"');
    expect(adminNav).toContain("usePathname()");
    expect(adminNav).toContain('aria-current={active ? "page" : undefined}');
    expect(adminNav).toContain("from-brand-600 to-brand-950 text-white");
    for (const icon of [
      "LayoutDashboard",
      "Store",
      "CreditCard",
      "ScrollText",
      "Settings",
    ]) {
      expect(adminNav).toContain(icon);
    }
    // The layout delegates to the component instead of inlining links.
    expect(adminLayout).toContain("<AdminNav pendingPayments={pendingPayments} />");
    expect(adminLayout).not.toContain("const ADMIN_NAV");
  });

  it("pharmacies page shows plan and status from the subscriptions list", () => {
    expect(pharmaciesPage).toContain("listSubscriptions()");
    expect(pharmaciesPage).toContain("subscriptionByOrg");
    expect(pharmaciesPage).toContain("Plan");
    expect(pharmaciesPage).toContain("Status");
    expect(pharmaciesPage).toContain("AdminStatusPill");
    expect(pharmaciesPage).toContain("AdminPlanChip");
  });

  it("subscriptions page has a summary strip and status badges", () => {
    expect(subscriptionsPage).toContain('count("trial")');
    expect(subscriptionsPage).toContain('count("active")');
    expect(subscriptionsPage).toContain("Pharmacies on trial");
    expect(subscriptionsPage).toContain("Paid & active");
    expect(subscriptionsPage).toContain("Pending payments");
    expect(subscriptionsPage).toContain("AdminStatusPill");
    // The end-date control from migration 0030 is untouched.
    expect(subscriptionsPage).toContain("setSubscriptionEndFormAction");
    expect(subscriptionsPage).toContain('name="newEndDate"');
  });

  it("every overview card is a real link that goes somewhere", () => {
    // The first refresh shipped stat cards that looked clickable but
    // went nowhere when tapped (user report, 2026-12-02). Each stat
    // now carries the page it opens.
    expect(adminHome).toContain('href: "/admin/pharmacies"');
    expect(adminHome).toContain('href: "/admin/subscriptions"');
    expect(adminHome).toContain("<Link");
    expect(adminHome).toContain("ChevronRight");
    expect(adminHome).toContain("AdminStatCard");
    // The attention rows link out too.
    expect(adminHome).toContain('href="/admin/subscriptions"');
    // Premium hero band replaces the plain page header.
    expect(adminHome).toContain("to-brand-950");
    expect(adminHomePage).not.toContain("PageHeader");
  });
});
