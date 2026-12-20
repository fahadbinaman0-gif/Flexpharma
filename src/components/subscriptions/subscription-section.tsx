import { SubscriptionPlansPayment } from "@/components/subscriptions/subscription-plans-payment";
import { SubscriptionView } from "@/components/subscriptions/subscription-view";
import {
  getMySubscription,
  listMySubscriptionPayments,
} from "@/lib/server/subscriptions";
import { getMyPlanUsage } from "@/lib/server/plan-limits";
import { getPlanPrices } from "@/lib/server/plan-prices";
import { getServerDictionary } from "@/lib/i18n/server";

/**
 * Subscription section on the Settings page. Owner-only — the
 * Settings page already enforces settings.manage. Current plan,
 * usage, plan cards, manual bKash / Nagad / bank payment form and
 * payment history. Presentation lives in SubscriptionView +
 * SubscriptionPlansPayment (owner, 2026-12-18).
 */
export async function SubscriptionSection() {
  const [subscription, payments, usage, prices] = await Promise.all([
    getMySubscription(),
    listMySubscriptionPayments(),
    getMyPlanUsage(),
    getPlanPrices(),
  ]);
  const t = await getServerDictionary();

  return (
    <SubscriptionView
      t={t}
      subscription={subscription}
      usage={usage}
      payments={payments}
      now={new Date()}
    >
      <SubscriptionPlansPayment
        currentPlan={subscription?.plan ?? null}
        prices={prices}
      />
    </SubscriptionView>
  );
}
