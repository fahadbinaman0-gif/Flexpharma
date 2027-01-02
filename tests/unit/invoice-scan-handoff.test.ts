import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  setPendingInvoicePages,
  takePendingInvoicePages,
} from "@/lib/invoice-scan-handoff";

describe("invoice scan handoff (Purchases camera -> review)", () => {
  it("hands captured pages over once, then clears", () => {
    const a = new File(["a"], "a.jpg", { type: "image/jpeg" });
    const b = new File(["b"], "b.jpg", { type: "image/jpeg" });
    setPendingInvoicePages([a, b]);
    expect(takePendingInvoicePages()).toEqual([a, b]);
    expect(takePendingInvoicePages()).toEqual([]);
  });

  it("caps at 4 pages", () => {
    const files = Array.from(
      { length: 6 },
      (_, i) => new File(["x"], `${i}.jpg`, { type: "image/jpeg" }),
    );
    setPendingInvoicePages(files);
    expect(takePendingInvoicePages()).toHaveLength(4);
  });

  it("Purchases page opens the camera dialog, not a scan-page link", () => {
    const page = readFileSync(
      "src/app/(dashboard)/purchases/page.tsx",
      "utf8",
    );
    expect(page).toContain("<ScanInvoiceButton />");
    expect(page).not.toContain('href="/purchases/scan"');
  });
});
