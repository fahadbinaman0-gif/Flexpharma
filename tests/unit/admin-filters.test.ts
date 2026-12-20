import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * Developer Panel filter rows (owner, 2026-12-19): All / Trial /
 * Active / Grace / Locked all visible at once on a phone like the
 * top nav — no sideways scrolling, last filter never cut off.
 */
const read = (relative: string) =>
  readFileSync(path.resolve(__dirname, relative), "utf8");

const ui = read("../../src/components/admin/admin-ui.tsx");
const list = read("../../src/components/admin/admin-pharmacy-list.tsx");
const subs = read("../../src/components/admin/admin-subscriptions.tsx");

describe("admin filter bar", () => {
  it("shows all five filters in one phone-width grid, never scrolling sideways", () => {
    expect(ui).toContain("export function AdminFilterBar");
    expect(ui).toContain("grid grid-cols-5");
    expect(ui).not.toContain("overflow-x-auto");
    for (const label of ["All", "Trial", "Active", "Grace", "Locked"]) {
      expect(ui).toContain(`label: "${label}"`);
    }
  });

  it("keeps counts and a clear active state", () => {
    expect(ui).toContain("counts[item.key]");
    expect(ui).toContain("aria-pressed={active}");
    expect(ui).toContain("from-brand-600 to-brand-950");
  });

  it("both pages use the shared bar with identical filter behaviour", () => {
    for (const source of [list, subs]) {
      expect(source).toContain("<AdminFilterBar");
      expect(source).toContain("value={filter}");
      expect(source).toContain("onChange={setFilter}");
      expect(source).not.toContain("overflow-x-auto");
    }
    expect(list).toContain('label="Filter pharmacies"');
    expect(subs).toContain('label="Filter subscriptions"');
  });
});
