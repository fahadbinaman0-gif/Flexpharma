import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * Welcome/setup page professional (owner, 2026-12-18): compact
 * brand header + one short line, hub-row choices with the
 * catalogue featured and "look around" secondary, uniform shelf
 * cards. Links/actions unchanged.
 */
const read = (rel: string) =>
  readFileSync(path.resolve(__dirname, "../..", rel), "utf8");

describe("Setup page — professional welcome", () => {
  const welcome = read("src/components/setup/setup-welcome.tsx");
  const page = read("src/app/(dashboard)/setup/page.tsx");
  const dismiss = read("src/components/setup/dismiss-welcome-button.tsx");
  const hub = read("src/components/layout/hub-link-card.tsx");

  it("page keeps the permission gate and renders the welcome", () => {
    expect(page).toContain("canUseShelfSetup");
    expect(page).toContain("SetupWelcome");
  });

  it("header is brand mark + title + one short subtitle", () => {
    expect(welcome).toContain("/flexpharma-mark.png");
    expect(welcome).toContain("s.subtitle");
    expect(welcome).not.toContain("s.description");
  });

  it("choices are hub rows, catalogue featured, links unchanged", () => {
    expect(welcome).toContain("HubLinkCard");
    expect(welcome).toContain('variant="featured"');
    expect(welcome).toContain('href="/medicines/catalog"');
    expect(welcome).toContain('href="#shelves"');
    expect(welcome).toContain('href="/medicines/import"');
    expect(hub).toContain('"featured"');
  });

  it("look-around is visually secondary (skip style)", () => {
    expect(dismiss).toContain("border-dashed");
    expect(dismiss).toContain("dismissWelcomeSetupAction");
    expect(dismiss).toContain('router.push("/dashboard")');
  });

  it("shelf cards are uniform with count and total chip", () => {
    expect(welcome).toContain("min-h-32");
    expect(welcome).toContain("s.shelvesTotal");
    expect(welcome).toContain("s.shelfCount");
    expect(welcome).toContain("scroll-mt-24");
    expect(welcome).toContain("xl:grid-cols-5");
  });

  it("no hint paragraphs anywhere on the page", () => {
    for (const hint of [
      "catalogueHint",
      "shelfHint",
      "excelHint",
      "shelvesHint",
      "lookAroundHint",
    ]) {
      expect(welcome).not.toContain(hint);
      expect(dismiss).not.toContain(hint);
    }
  });
});
