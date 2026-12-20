import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { formatBDTCompact } from "@/lib/money";

const src = readFileSync(
  path.resolve(__dirname, "../../src/components/sales/pos-screen.tsx"),
  "utf8",
);

describe("POS row name not squeezed on mobile (owner 2026-12-20)", () => {
  it("compact price drops .00, keeps paisa", () => {
    expect(formatBDTCompact(650, "en")).toBe("৳650");
    expect(formatBDTCompact(1250, "en")).toBe("৳1,250");
    expect(formatBDTCompact("12.50", "en")).toBe("৳12.50");
    expect(formatBDTCompact(650, "bn")).toContain("৬৫০");
    expect(formatBDTCompact(Number.NaN, "en")).toBe("৳0");
  });

  it("price column fixed narrow, chip compact, name wraps two lines", () => {
    expect(src).toContain("w-[88px] shrink-0 flex-col items-end");
    expect(src).toContain("formatBDTCompact(stripPrice(entry.unitPrice, pieces), locale)");
    expect(src).toContain("line-clamp-2 break-words leading-tight");
    expect(src).not.toContain("/ ${t.pos.strip}`");
  });
});
