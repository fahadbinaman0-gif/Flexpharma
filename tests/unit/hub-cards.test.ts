import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * Professional compact hub cards app-wide (owner, 2026-12-17):
 * navigation/menu cards are icon + title + chevron rows with no
 * description paragraphs, all through the one HubLinkCard.
 */
const read = (rel: string) =>
  readFileSync(path.resolve(__dirname, "../..", rel), "utf8");

describe("Hub cards — compact professional rows", () => {
  it("the shared row is icon + title + chevron, no description", () => {
    const card = read("src/components/layout/hub-link-card.tsx");
    expect(card).toContain("ChevronRight");
    expect(card).toContain("size-11");
    expect(card).not.toContain("description:");
  });

  it("Settings, Manage, Reports and Directory use the shared row", () => {
    for (const page of [
      "src/components/settings/settings-hub.tsx",
      "src/app/(dashboard)/settings/manage/page.tsx",
      "src/app/(dashboard)/reports/page.tsx",
      "src/app/(dashboard)/directory/page.tsx",
    ]) {
      expect(read(page)).toContain("HubLinkCard");
    }
  });

  it("Manage and Reports cards carry no description/body text", () => {
    const manage = read("src/app/(dashboard)/settings/manage/page.tsx");
    expect(manage).not.toContain("description:");
    expect(manage).not.toContain("link.description");
    expect(manage).toContain('href: "/branches"');
    expect(manage).toContain('href: "/staff"');
    expect(manage).not.toContain('href: "/medicines"');
    const reports = read("src/app/(dashboard)/reports/page.tsx");
    expect(reports).not.toContain("link.body");
    expect(reports).not.toContain(".body,");
    // Profit link stays Owner-only (cost.view).
    expect(reports).toContain("canViewCost");
  });

  it("premium cards flip in dark mode (no white card, invisible text)", () => {
    // Owner, 2026-12-30: dark theme showed white premium cards with
    // near-white titles — an arbitrary bg-[linear-gradient(#ffffff…)]
    // ignores dark:from/via/to, so the surface must use gradient
    // stops the dark variants can actually override.
    for (const file of [
      "src/components/layout/hub-link-card.tsx",
      "src/components/settings/settings-logout-row.tsx",
      "src/components/subscriptions/subscription-plans-payment.tsx",
    ]) {
      const src = read(file);
      expect(src).not.toContain("bg-[linear-gradient(160deg,#ffffff");
      expect(src).toContain("dark:from-slate-900");
    }
  });

  it("setup choices show no hint paragraphs", () => {
    const setup = read("src/components/setup/setup-welcome.tsx");
    expect(setup).not.toContain("catalogueHint");
    expect(setup).not.toContain("shelfHint");
    expect(setup).not.toContain("excelHint");
    expect(setup).not.toContain("shelvesHint");
    const dismiss = read("src/components/setup/dismiss-welcome-button.tsx");
    expect(dismiss).not.toContain("lookAroundHint");
  });
});
