import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const source = readFileSync(
  join(process.cwd(), "src/components/setup/shelf-detail.tsx"),
  "utf8",
);

describe("shelf sticky save bar", () => {
  it("keeps the save button visible while scrolling", () => {
    expect(source).toContain("sticky bottom-[max(0.75rem,env(safe-area-inset-bottom))]");
    expect(source).toContain("safe-area-inset-bottom");
  });

  it("shows the selected count and disables save at zero", () => {
    expect(source).toContain("selectedCount");
    expect(source).toContain("disabled={isPending || selectedCount === 0}");
  });
});
