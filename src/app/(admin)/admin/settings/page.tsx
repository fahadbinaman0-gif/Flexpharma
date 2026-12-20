import { CreditCard, Hourglass } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { PlatformSettingForm } from "@/components/admin/platform-setting-form";
import { AdminSection } from "@/components/admin/admin-ui";
import { listPlatformSettings } from "@/lib/server/platform-admin";
import { getDeveloperCredential } from "@/lib/server/developer-session";
import { SetDeveloperLoginForm } from "@/components/admin/developer-login-forms";
import { settingRange } from "@/lib/validation/platform-settings";
import {
  PLANS,
  PLAN_ORDER,
  planPriceKey,
} from "@/lib/subscriptions/plans";
import type { PlatformSettingKey } from "@/lib/validation/platform-settings";

/**
 * Developer Panel — Settings (professional pass, owner 2026-12-19).
 * The two numbers the platform runs on; every change is audit-logged.
 * Plan prices are editable here (owner, 2026-12-19): one
 * platform_settings row per plan, read by every price surface —
 * landing, pricing, subscription page. PLANS is the fallback when
 * a row is missing. A change applies to new payments only.
 */
const SETTING_META = [
  {
    key: "trial_days" as const,
    label: "Trial length",
    description: "Free trial days for a new pharmacy.",
    icon: Hourglass,
  },
  {
    key: "subscription_period_days" as const,
    label: "Paid period",
    description: "Days a verified payment keeps active.",
    icon: CreditCard,
  },
] as const;

export default async function AdminSettingsPage() {
  const [settings, developerCredential] = await Promise.all([
    listPlatformSettings(),
    getDeveloperCredential(),
  ]);
  const byKey = new Map(settings.map((row) => [row.key, row.value]));

  return (
    <div>
      <PageHeader
        title="Settings"
        description="Every change is written to the audit log."
      />

      <div className="space-y-3">
        {SETTING_META.map((meta) => {
          const value = byKey.get(meta.key);
          const range = settingRange(meta.key);
          return (
            <Card key={meta.key}>
              <CardContent className="flex items-start gap-3 p-4">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-brand-50 to-brand-100/70 text-brand-700 ring-1 ring-inset ring-brand-100 dark:from-brand-950/80 dark:to-brand-900/50 dark:text-brand-300 dark:ring-brand-900">
                  <meta.icon className="size-5" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <PlatformSettingForm
                    settingKey={meta.key}
                    label={meta.label}
                    description={meta.description}
                    value={typeof value === "number" ? value : 0}
                    min={range.min}
                    max={range.max}
                  />
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <AdminSection title="Plan prices">
        <div className="grid gap-3 sm:grid-cols-2">
          {PLAN_ORDER.map((key) => {
            const plan = PLANS[key];
            const settingKey = planPriceKey(key) as PlatformSettingKey;
            const value = byKey.get(settingKey);
            const range = settingRange(settingKey);
            return (
              <Card key={key}>
                <CardContent className="p-4">
                  <PlatformSettingForm
                    settingKey={settingKey}
                    label={`${plan.name}${plan.priceNote ? " (from)" : ""}`}
                    description="Per month. Applies to new payments everywhere."
                    value={
                      typeof value === "number" ? value : plan.priceMonthly
                    }
                    min={range.min}
                    max={range.max}
                    unit="৳/month"
                  />
                </CardContent>
              </Card>
            );
          })}
        </div>
        <p className="mt-3 text-xs text-muted-foreground">
          Manual payments: bKash, Nagad, bank transfer. Paid
          subscriptions never change.
        </p>
      </AdminSection>

      <AdminSection title="Developer login">
        <Card>
          <CardContent className="p-4">
            <SetDeveloperLoginForm
              currentUsername={developerCredential?.username ?? null}
            />
            <p className="mt-3 text-xs text-muted-foreground">
              Log in at /admin/login with this username and password.
              Your owner email account also opens the panel, so you
              can reset it here if you forget.
            </p>
          </CardContent>
        </Card>
      </AdminSection>
    </div>
  );
}
