import { BackToSettingsLink } from "@/components/settings/back-to-settings-link";
import { SubscriptionSection } from "@/components/subscriptions/subscription-section";

/**
 * Settings sub-page — subscription (plan, trial end, payments).
 * Owner only; the settings layout enforces settings.manage before
 * this renders. The section renders its own heading.
 */
export default async function SettingsSubscriptionPage() {
  return (
    <div>
      <BackToSettingsLink />
      <SubscriptionSection />
    </div>
  );
}
