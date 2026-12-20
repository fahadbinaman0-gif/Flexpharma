import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (path: string) =>
  readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

describe("staff page professional (owner 2026-12-20)", () => {
  const table = read("src/components/staff/staff-table.tsx");
  const form = read("src/components/staff/staff-create-form.tsx");
  const dict = read("src/lib/i18n/dictionary.ts");

  it("member cards: avatar initial, role colours, status dot never squeezed", () => {
    expect(table).toContain("initial(member)");
    expect(table).toContain("Crown");
    expect(table).toContain("statusDot");
    expect(table).toContain("shrink-0 items-center gap-1.5 rounded-full");
    expect(table).toContain("membersTitle");
  });

  it("add form: segmented role, short hint EN+BN", () => {
    expect(form).toContain("useWatch");
    expect(form).not.toContain("<select");
    expect(dict).toContain("8+ characters, letters + numbers. Tell it to them.");
    expect(dict).toContain("membersTitle: \"টিমের সদস্য\"");
  });

  it("actions unchanged", () => {
    expect(table).toContain("setStaffStatusFormAction.bind");
    expect(form).toContain("createStaffAction");
  });
});
