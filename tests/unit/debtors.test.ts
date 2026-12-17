import { describe, expect, it } from "vitest";
import {
  buildDebtorWhatsAppUrl,
  buildDebtors,
  dhakaISODate,
  filterDebtors,
  oldestUnpaidByCustomer,
  saleDuePaisa,
  toPaisa,
  type DebtorCustomer,
} from "@/lib/debtors";
import { dictionaries } from "@/lib/i18n/dictionary";
import { NAV_ITEMS } from "@/lib/navigation";

/**
 * Debtors (baki list): balance > 0 filtering, biggest-first sort,
 * paisa-exact totals, oldest-unpaid derivation mirroring the
 * sale_due RPC formula, and the WhatsApp reminder link.
 */

const customer = (
  id: string,
  name: string,
  extra: Partial<DebtorCustomer> = {},
): DebtorCustomer => ({
  id,
  name,
  phone: null,
  isActive: true,
  ...extra,
});

describe("toPaisa", () => {
  it("converts taka to integer paisa exactly", () => {
    expect(toPaisa(0)).toBe(0);
    expect(toPaisa(1.2)).toBe(120);
    expect(toPaisa("1250.55")).toBe(125055);
    expect(toPaisa(0.1 + 0.2)).toBe(30);
  });

  it("treats missing or junk amounts as zero", () => {
    expect(toPaisa(null)).toBe(0);
    expect(toPaisa(undefined)).toBe(0);
    expect(toPaisa("not a number")).toBe(0);
    expect(toPaisa(Number.NaN)).toBe(0);
  });
});

describe("buildDebtors", () => {
  const customers = [
    customer("a", "Arif"),
    customer("b", "Babul"),
    customer("c", "Champa"),
    customer("d", "Dulal", { isActive: false }),
    customer("e", "Elias"),
  ];

  it("keeps only balances above zero, biggest due first", () => {
    const { debtors } = buildDebtors({
      customers,
      balances: { a: 250.5, b: 0, c: 1000, d: 75.25, e: -40 },
      oldestUnpaid: {},
      todayISO: "2026-12-11",
    });
    expect(debtors.map((d) => d.id)).toEqual(["c", "a", "d"]);
    expect(debtors.map((d) => d.amountPaisa)).toEqual([100000, 25050, 7525]);
  });

  it("includes deactivated customers who still owe, marked inactive", () => {
    const { debtors } = buildDebtors({
      customers,
      balances: { d: 75.25 },
      oldestUnpaid: {},
      todayISO: "2026-12-11",
    });
    expect(debtors).toHaveLength(1);
    expect(debtors[0].isActive).toBe(false);
  });

  it("ignores a sub-paisa float-dust balance", () => {
    const { debtors, totalPaisa } = buildDebtors({
      customers,
      balances: { a: 0.004 },
      oldestUnpaid: {},
      todayISO: "2026-12-11",
    });
    expect(debtors).toEqual([]);
    expect(totalPaisa).toBe(0);
  });

  it("totals in paisa without float drift", () => {
    const { totalPaisa } = buildDebtors({
      customers,
      balances: { a: 0.1, b: 0.2, c: 999.99 },
      oldestUnpaid: {},
      todayISO: "2026-12-11",
    });
    expect(totalPaisa).toBe(10 + 20 + 99999);
  });

  it("breaks amount ties by name for a stable order", () => {
    const { debtors } = buildDebtors({
      customers: [customer("x", "Zakir"), customer("y", "Anwar")],
      balances: { x: 100, y: 100 },
      oldestUnpaid: {},
      todayISO: "2026-12-11",
    });
    expect(debtors.map((d) => d.name)).toEqual(["Anwar", "Zakir"]);
  });

  it("derives the oldest-baki age in whole days, never negative", () => {
    const { debtors } = buildDebtors({
      customers,
      balances: { a: 100, b: 100, c: 100 },
      oldestUnpaid: { a: "2026-11-18", b: "2026-12-11", c: "2026-12-20" },
      todayISO: "2026-12-11",
    });
    const byId = Object.fromEntries(debtors.map((d) => [d.id, d]));
    expect(byId.a.oldestAgeDays).toBe(23);
    expect(byId.b.oldestAgeDays).toBe(0);
    expect(byId.c.oldestAgeDays).toBe(0);
  });

  it("leaves the age null when no open sale could be derived", () => {
    const { debtors } = buildDebtors({
      customers,
      balances: { a: 100 },
      oldestUnpaid: {},
      todayISO: "2026-12-11",
    });
    expect(debtors[0].oldestUnpaidDate).toBeNull();
    expect(debtors[0].oldestAgeDays).toBeNull();
  });
});

describe("saleDuePaisa (sale_due formula)", () => {
  it("is total minus refunds minus net received", () => {
    const due = saleDuePaisa(
      { total: 1000 },
      [
        { saleId: "s1", direction: "in", amount: 400 },
        { saleId: "s1", direction: "in", amount: 100.5 },
        // A refund paid back out raises the due again, exactly as
        // the RPC's net-received term does.
        { saleId: "s1", direction: "out", amount: 50 },
      ],
      [{ saleId: "s1", refundAmount: 200 }],
    );
    // 1000 − 200 − (400 + 100.50 − 50) = 349.50
    expect(due).toBe(34950);
  });

  it("is zero when fully paid", () => {
    expect(
      saleDuePaisa(
        { total: "250.00" },
        [{ saleId: "s1", direction: "in", amount: 250 }],
        [],
      ),
    ).toBe(0);
  });
});

describe("oldestUnpaidByCustomer", () => {
  const sale = (
    id: string,
    customerId: string | null,
    total: number,
    createdAt: string,
    status = "completed",
  ) => ({ id, customerId, status, total, createdAt });

  it("picks the oldest completed sale that still has a due", () => {
    const oldest = oldestUnpaidByCustomer(
      [
        sale("s1", "a", 500, "2026-11-01T10:00:00+06:00"), // paid off
        sale("s2", "a", 800, "2026-11-18T10:00:00+06:00"), // part-paid
        sale("s3", "a", 300, "2026-12-05T10:00:00+06:00"), // unpaid
        sale("s4", "b", 900, "2026-10-01T10:00:00+06:00", "returned"),
        sale("s5", null, 900, "2026-09-01T10:00:00+06:00"), // walk-in
      ],
      [
        { saleId: "s1", direction: "in", amount: 500 },
        { saleId: "s2", direction: "in", amount: 300 },
      ],
      [],
    );
    expect(oldest).toEqual({ a: "2026-11-18" });
  });

  it("a return that clears the due removes the sale from the age", () => {
    const oldest = oldestUnpaidByCustomer(
      [
        sale("s1", "a", 500, "2026-11-01T10:00:00+06:00"),
        sale("s2", "a", 500, "2026-11-20T10:00:00+06:00"),
      ],
      [{ saleId: "s1", direction: "in", amount: 200 }],
      // 500 total − 300 returned − 200 received = 0 due.
      [{ saleId: "s1", refundAmount: 300 }],
    );
    expect(oldest).toEqual({ a: "2026-11-20" });
  });

  it("dates the sale by the Dhaka calendar day, not UTC", () => {
    // 19:30 UTC on 1 Dec is 01:30 on 2 Dec in Dhaka.
    expect(dhakaISODate("2026-12-01T19:30:00Z")).toBe("2026-12-02");
    expect(dhakaISODate("not a date")).toBeNull();
    const oldest = oldestUnpaidByCustomer(
      [sale("s1", "a", 500, "2026-12-01T19:30:00Z")],
      [],
      [],
    );
    expect(oldest).toEqual({ a: "2026-12-02" });
  });
});

describe("filterDebtors", () => {
  const { debtors } = buildDebtors({
    customers: [
      customer("a", "Arif Hossain", { phone: "01712-345678" }),
      customer("b", "Babul Mia", { phone: "+880 1812 999888" }),
      customer("c", "Champa", { phone: null }),
    ],
    balances: { a: 300, b: 200, c: 100 },
    oldestUnpaid: {},
    todayISO: "2026-12-11",
  });

  it("matches name case-insensitively and phone by digits", () => {
    expect(filterDebtors(debtors, "arif").map((d) => d.id)).toEqual(["a"]);
    expect(filterDebtors(debtors, "999888").map((d) => d.id)).toEqual(["b"]);
    expect(filterDebtors(debtors, "01712").map((d) => d.id)).toEqual(["a"]);
    expect(filterDebtors(debtors, "nobody")).toEqual([]);
    expect(filterDebtors(debtors, "  ")).toHaveLength(3);
  });
});

describe("buildDebtorWhatsAppUrl", () => {
  const base = {
    customerName: "Arif",
    pharmacyName: "Flexpharma Medicine",
    amountText: "৳1,250.50",
  };

  it("fills the EN template and opens the customer's chat", () => {
    const url = buildDebtorWhatsAppUrl({
      ...base,
      template: dictionaries.en.debtors.whatsappMessage,
      customerPhone: "01712-345678",
    });
    expect(url).not.toBeNull();
    expect(url!.startsWith("https://wa.me/8801712345678?text=")).toBe(true);
    const text = decodeURIComponent(url!.split("?text=")[1]);
    expect(text).toContain("Arif");
    expect(text).toContain("Flexpharma Medicine");
    expect(text).toContain("৳1,250.50");
    expect(text).not.toContain("{");
  });

  it("fills the BN template the same way", () => {
    const url = buildDebtorWhatsAppUrl({
      ...base,
      template: dictionaries.bn.debtors.whatsappMessage,
      customerPhone: "+8801712345678",
    });
    const text = decodeURIComponent(url!.split("?text=")[1]);
    expect(text).toContain("আসসালামু আলাইকুম Arif");
    expect(text).toContain("৳1,250.50");
    expect(text).not.toContain("{");
  });

  it("accepts the 01…, 880… and 1… Bangladeshi forms", () => {
    for (const phone of ["01712345678", "8801712345678", "1712345678"]) {
      const url = buildDebtorWhatsAppUrl({
        ...base,
        template: dictionaries.en.debtors.whatsappMessage,
        customerPhone: phone,
      });
      expect(url!.startsWith("https://wa.me/8801712345678?text=")).toBe(true);
    }
  });

  it("returns null (button hidden) without a valid BD mobile", () => {
    for (const phone of [null, undefined, "", "12345", "442071234567", "0171234567"]) {
      expect(
        buildDebtorWhatsAppUrl({
          ...base,
          template: dictionaries.en.debtors.whatsappMessage,
          customerPhone: phone,
        }),
      ).toBeNull();
    }
  });
});

describe("debtors navigation", () => {
  it("sits in the sidebar under the customers module permission", () => {
    const item = NAV_ITEMS.find((nav) => nav.href === "/debtors");
    expect(item).toBeDefined();
    expect(item!.labelKey).toBe("debtors");
    expect(item!.permission).toBe("customers.manage");
    // In the Sell section right after Sales (owner, 2026-12-16:
    // sidebar separated into Sell / Stock / Patients / Manage).
    expect(item!.group).toBe("sell");
    const hrefs = NAV_ITEMS.map((nav) => nav.href);
    expect(hrefs.indexOf("/debtors")).toBe(hrefs.indexOf("/sales") + 1);
  });
});
