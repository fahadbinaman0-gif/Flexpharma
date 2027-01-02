import { describe, expect, it } from "vitest";
import {
  INVOICE_DETAIL_LINE_MAX_ITEMS,
  invoiceItemDetailLine,
} from "@/lib/invoice-items";

describe("invoice item detail line", () => {
  const base = {
    eachLabel: "৳80.00 each",
    company: "Square Pharmaceuticals PLC, Pabna",
  };

  it("shows short company first, then each price, no batch, on a small invoice", () => {
    const line = invoiceItemDetailLine({ ...base, itemCount: 3 });
    expect(line).toBe("Square · ৳80.00 each");
    expect(line).not.toContain("Batch");
  });

  it("keeps company at the boundary (10 items)", () => {
    expect(
      invoiceItemDetailLine({ ...base, itemCount: INVOICE_DETAIL_LINE_MAX_ITEMS }),
    ).toContain("Square");
  });

  it("drops company past 10 items but keeps each price", () => {
    expect(
      invoiceItemDetailLine({
        ...base,
        itemCount: INVOICE_DETAIL_LINE_MAX_ITEMS + 1,
      }),
    ).toBe("৳80.00 each");
  });

  it("omits missing company without placeholders", () => {
    expect(
      invoiceItemDetailLine({ ...base, itemCount: 2, company: null }),
    ).toBe("৳80.00 each");
    expect(
      invoiceItemDetailLine({ ...base, itemCount: 2, company: "" }),
    ).toBe("৳80.00 each");
  });
});
