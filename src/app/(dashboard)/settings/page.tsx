import { SettingsHub } from "@/components/settings/settings-hub";
import { getServerDictionary, getServerLocale } from "@/lib/i18n/server";
import { signOutAction } from "@/lib/server/auth-actions";
import { getMyPlan } from "@/lib/server/plan-limits";
import { PLANS } from "@/lib/subscriptions/plans";

/**
 * Settings hub — Owner only (the layout enforces settings.manage).
 * Grouped professional cards (owner, 2026-12-19): Subscription
 * featured with the real plan name, Pharmacy and Account groups,
 * no description lines. There is no delete-pharmacy control: an
 * organization is closed (status), never deleted.
 */
export default async function SettingsPage() {
  const [t, locale] = await Promise.all([
    getServerDictionary(),
    getServerLocale(),
  ]);
  // Real plan name for the Subscription chip; a failed lookup just
  // drops the chip — the hub itself must always render.
  let planName: string | null = null;
  try {
    planName = PLANS[await getMyPlan()].name;
  } catch {
    planName = null;
  }
  return (
    <SettingsHub
      t={t}
      locale={locale}
      planName={planName}
      signOutAction={signOutAction}
    />
  );
}
