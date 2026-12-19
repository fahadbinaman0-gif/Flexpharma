import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(path, "utf8");

/**
 * Subscription page professional redesign (owner, 2026-12-18):
 * current-plan card with status badge + days left + usage progress,
 * selectable plan cards feeding the payment form, short steps,
 * tidy payment history. Prices/limits only from PLANS.
 */
describe("subscription professional page", () => {
  const view = read("src/components/subscriptions/subscription-view.tsx");
  const plans = read(
    "src/components/subscriptions/subscription-plans-payment.tsx",
  );
  const form = read("src/components/subscriptions/subscription-payment-form.tsx");

  it("current plan card shows badge, days left and usage progress", () => {
    expect(view).toContain("currentPlan");
    expect(view).toContain("subscriptionEnforcement");
    expect(view).toContain('role="progressbar"');
    expect(view).toContain("paymentStatuses");
  });

  it("plan cards come from PLANS and mark the current plan", () => {
    expect(plans).toContain("PLAN_ORDER");
    expect(plans).toContain("isCurrent");
    expect(plans).toContain("aria-pressed");
    expect(plans).not.toContain("499");
    expect(plans).not.toContain("1499");
  });

  it("selecting a plan syncs the payment form plan and amount", () => {
    expect(form).toContain("selectedPlan");
    expect(form).toContain('setValue("amount", PLANS[selectedPlan].priceMonthly)');
    expect(form).toContain("submitSubscriptionPaymentAction");
  });
});
