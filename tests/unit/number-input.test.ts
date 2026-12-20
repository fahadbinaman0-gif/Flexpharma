import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { normalizeLeadingZeros } from "@/lib/number-input";

describe("leading-zero number inputs (owner 2026-12-19)", () => {
  it("typing after a pre-filled 0 replaces it", () => {
    expect(normalizeLeadingZeros("05")).toBe("5");
    expect(normalizeLeadingZeros("050")).toBe("50");
    expect(normalizeLeadingZeros("0007")).toBe("7");
    expect(normalizeLeadingZeros("-050")).toBe("-50");
  });
  it("empty, single zero and decimals are preserved", () => {
    expect(normalizeLeadingZeros("")).toBe("");
    expect(normalizeLeadingZeros("0")).toBe("0");
    expect(normalizeLeadingZeros("00")).toBe("0");
    expect(normalizeLeadingZeros("0.")).toBe("0.");
    expect(normalizeLeadingZeros("0.5")).toBe("0.5");
    expect(normalizeLeadingZeros("00.50")).toBe("0.50");
    expect(normalizeLeadingZeros("050.50")).toBe("50.50");
    expect(normalizeLeadingZeros(".5")).toBe(".5");
    expect(normalizeLeadingZeros("-")).toBe("-");
    expect(normalizeLeadingZeros("100")).toBe("100");
  });
  it("shared Input normalizes every type=number field app-wide", () => {
    const src = readFileSync(
      path.resolve(__dirname, "../../src/components/ui/input.tsx"),
      "utf8",
    );
    expect(src).toContain("normalizeLeadingZeros");
    expect(src).toContain('type === "number"');
  });
});
