import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * Static guard — the brand at the top of every shell is a link home.
 * The top bar (the only brand visible on phones, where the sidebar
 * hides behind the menu) goes to the dashboard; the Developer Panel
 * header goes to the panel home; the sidebar brand and the public
 * header already linked home.
 */
const topBar = readFileSync(
  path.resolve(__dirname, "../../src/components/layout/topbar.tsx"),
  "utf8",
);
const sidebar = readFileSync(
  path.resolve(__dirname, "../../src/components/layout/sidebar.tsx"),
  "utf8",
);
const adminLayout = readFileSync(
  path.resolve(__dirname, "../../src/app/(admin)/layout.tsx"),
  "utf8",
);
const publicLayout = readFileSync(
  path.resolve(__dirname, "../../src/app/(public)/layout.tsx"),
  "utf8",
);
const appShell = readFileSync(
  path.resolve(__dirname, "../../src/components/layout/app-shell.tsx"),
  "utf8",
);

describe("Brand link home", () => {
  it("the top bar brand links to the dashboard", () => {
    expect(topBar).toContain('href="/dashboard"');
  });

  it("the sidebar brand links to the dashboard", () => {
    expect(sidebar).toContain('href="/dashboard"');
  });

  it("the Developer Panel header links to the panel home", () => {
    expect(adminLayout).toContain('href="/admin"');
  });

  it("the public header brand links to the landing page", () => {
    expect(publicLayout).toContain('href="/"');
  });

  it("the top bar stays visible while scrolling (sticky wrapper)", () => {
    // Sticky only works when the sticky element spans the page: the
    // header's old print:hidden wrapper was exactly header-tall, so
    // the bar scrolled away. The wrapper itself is sticky now.
    expect(appShell).toContain('className="sticky top-0 z-30 print:hidden"');
    expect(topBar).not.toContain("sticky top-0");
  });

  it("the top bar shows the logo mark and the whole tagline", () => {
    expect(topBar).toContain('src="/flexpharma-mark.png"');
    expect(topBar).toContain('alt="Flexpharma logo"');
    // The tagline wraps instead of truncating: "Manage Your Pharmacy.
    // Simplify Your Business." must be fully readable on a phone.
    expect(topBar).not.toContain("truncate text-xs");
    expect(topBar).toContain("min-h-16");
  });

  it("the account button shows the pharmacy name, not the email", () => {
    const logoutButton = readFileSync(
      path.resolve(
        __dirname,
        "../../src/components/layout/logout-button.tsx",
      ),
      "utf8",
    );
    const dashboardLayout = readFileSync(
      path.resolve(__dirname, "../../src/app/(dashboard)/layout.tsx"),
      "utf8",
    );
    expect(logoutButton).toContain("{displayName ?? email}");
    expect(topBar).toContain("displayName={pharmacyName}");
    expect(dashboardLayout).toContain(
      "pharmacyName={profile?.name ?? null}",
    );
  });
});
