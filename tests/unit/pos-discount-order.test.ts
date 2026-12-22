import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

const screen = readFileSync(
  path.resolve(__dirname, "../../src/components/sales/pos-screen.tsx"),
  "utf8",
);

describe("POS discount box below payment method (owner 2026-12-20)", () => {
  it("orders payment method, then discount input, then cash received", () => {
    const method = screen.indexOf("<Label>{t.pos.paymentMethod}</Label>");
    const discount = screen.indexOf('htmlFor="pos-discount"');
    const received = screen.indexOf('htmlFor="pos-received"');
    expect(method).toBeGreaterThan(-1);
    expect(discount).toBeGreaterThan(method);
    expect(received).toBeGreaterThan(discount);
  });
});
