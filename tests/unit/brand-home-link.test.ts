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

  it("the top bar shows the logo mark and the tagline without breaking the phone header", () => {
    expect(topBar).toContain('src="/flexpharma-mark.png"');
    expect(topBar).toContain('alt="Flexpharma logo"');
    // The tagline used to wrap to four lines on a phone and squeeze
    // the name to "FL..." (user screenshot 2026-12-04): it is
    // hidden below sm and kept to one truncated line from sm up.
    expect(topBar).toContain("hidden truncate text-xs");
    expect(topBar).toContain("sm:block");
    // The mark stays on every screen, a touch smaller on a phone
    // (32px instead of 36px): it was hidden below sm for one deploy
    // and the user said the header looked empty without it
    // (2026-12-04) — the name alone is not enough. The single-button
    // language toggle and the tighter spacing make room for both.
    expect(topBar).toContain("size-8 shrink-0 rounded-md sm:size-9");
    expect(topBar).toContain("min-h-16");
  });

  it("the phone header leaves room for the brand name", () => {
    // Tighter spacing below sm, and the language toggle shows only
    // the language you would switch TO (one button, not two), so
    // "Flexpharma" fits on a 360px phone. From sm up both toggle
    // buttons and the wider spacing return.
    expect(topBar).toContain("gap-2 border-b");
    expect(topBar).toContain("px-3 py-2");
    const toggle = readFileSync(
      path.resolve(
        __dirname,
        "../../src/components/layout/language-toggle.tsx",
      ),
      "utf8",
    );
    expect(toggle).toContain(
      '"hidden bg-primary text-primary-foreground sm:block"',
    );
    const accountMenu = readFileSync(
      path.resolve(
        __dirname,
        "../../src/components/layout/account-menu.tsx",
      ),
      "utf8",
    );
    expect(accountMenu).toContain("px-2 py-1.5");
    expect(accountMenu).toContain("sm:px-2.5");
  });

  it("the account button shows the pharmacy name, not the email", () => {
    const accountMenu = readFileSync(
      path.resolve(
        __dirname,
        "../../src/components/layout/account-menu.tsx",
      ),
      "utf8",
    );
    const dashboardLayout = readFileSync(
      path.resolve(__dirname, "../../src/app/(dashboard)/layout.tsx"),
      "utf8",
    );
    expect(accountMenu).toContain("{displayName ?? email}");
    expect(topBar).toContain("displayName={pharmacyName}");
    expect(dashboardLayout).toContain(
      "pharmacyName={profile?.name ?? null}",
    );
  });
});
