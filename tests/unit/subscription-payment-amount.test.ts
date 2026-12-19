import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(__dirname, "..", "..", "src");

function read(rel: string): string {
  return readFileSync(join(root, rel), "utf8");
}

describe("subscription payment amount follows the plan (user, 2026-12-05)", () => {
  it("the plan select fills the amount with the selected plan's price", () => {
    const form = read("components/subscriptions/subscription-payment-form.tsx");
    // The amount comes from PLANS, never a hardcoded price.
    expect(form).toContain('from "@/lib/subscriptions/plans"');
    expect(form).toContain('register("plan", {');
    expect(form).toContain('setValue(');
    expect(form).toContain('"amount",');
    expect(form).toContain("PLANS[");
    expect(form).toContain(".priceMonthly");
    // The default is the card-selected plan's price, Starter when
    // no plan card selection is passed (2026-12-18).
    expect(form).toContain(
      'amount: PLANS[selectedPlan ?? "starter"].priceMonthly',
    );
  });

  it("every plan has a monthly price to fill in", () => {
    const plans = read("lib/subscriptions/plans.ts");
    for (const price of [499, 799, 1499, 2499]) {
      expect(plans).toContain(`priceMonthly: ${price}`);
    }
  });
});
