import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * Static guard for Phase 8 subscription enforcement (7-day grace,
 * then lock — user decision 2026-11-29).
 *
 * The dashboard layout hides the pages of a locked pharmacy, but a
 * Server Action can still be called directly, so the business write
 * actions must refuse when the subscription is locked:
 * requireUsableSubscription() after requirePermission() in each one.
 * The renewal path (submit a subscription payment) must NOT be
 * guarded — paying is how a locked pharmacy gets back in.
 */
const GUARDED: Record<string, string[]> = {
  "src/lib/server/sale-actions.ts": [
    "reverseSaleAction",
  ],
  "src/lib/server/purchase-actions.ts": [
    "createPurchaseAction",
    "confirmPurchaseAction",
    "recordPurchasePaymentAction",
    "reversePurchaseAction",
  ],
  "src/lib/server/inventory-actions.ts": [
    "createMedicineAction",
    "addBatchAction",
    "adjustStockAction",
  ],
  "src/lib/server/expense-actions.ts": ["createExpenseAction"],
};

function functionBody(source: string, name: string): string {
  const start = source.indexOf(`export async function ${name}(`);
  expect(start).toBeGreaterThanOrEqual(0);
  const next = source.indexOf("\nexport async function ", start + 1);
  return next === -1 ? source.slice(start) : source.slice(start, next);
}

describe("subscription enforcement in write actions", () => {
  for (const [file, functions] of Object.entries(GUARDED)) {
    const source = readFileSync(path.resolve(__dirname, "../../", file), "utf8");
    for (const fn of functions) {
      it(`${fn} refuses when the subscription is locked`, () => {
        expect(functionBody(source, fn)).toContain(
          "await requireUsableSubscription();",
        );
      });
    }
  }

  it("createSaleAction refuses when the subscription is locked", () => {
    const source = readFileSync(
      path.resolve(__dirname, "../../src/lib/server/sale-actions.ts"),
      "utf8",
    );
    // The counter sale and the offline sync share runCreateSale —
    // the subscription guard lives there, and both actions call it.
    expect(source).toContain("await runCreateSale({");
    const start = source.indexOf("async function runCreateSale(");
    expect(start).toBeGreaterThanOrEqual(0);
    const body = source.slice(start);
    expect(body).toContain("await requireUsableSubscription();");
    expect(body).toContain('await requirePermission("pos.sell");');
  });

  it("the renewal path is NOT guarded (paying is the way back in)", () => {
    const source = readFileSync(
      path.resolve(__dirname, "../../src/lib/server/subscription-actions.ts"),
      "utf8",
    );
    expect(functionBody(source, "submitSubscriptionPaymentAction")).not.toContain(
      "requireUsableSubscription",
    );
  });

  it("the dashboard layout renders a grace banner and a lock screen", () => {
    const source = readFileSync(
      path.resolve(__dirname, "../../src/app/(dashboard)/layout.tsx"),
      "utf8",
    );
    expect(source).toContain("subscriptionEnforcement");
    expect(source).toContain("graceDaysLeft");
    // The banner/lock copy now comes from the dictionary (EN + BN),
    // so the layout references the keys, not the English sentence.
    expect(source).toContain("t.subscription.expiredTitle");
    expect(source).toContain("t.subscription.daysLeftMany");
    expect(source).toContain("SubscriptionSection");
  });
});
