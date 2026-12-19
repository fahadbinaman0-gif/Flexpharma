import { CreditCard, Hourglass } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { PlatformSettingForm } from "@/components/admin/platform-setting-form";
import { AdminSection } from "@/components/admin/admin-ui";
import { listPlatformSettings } from "@/lib/server/platform-admin";
import { settingRange } from "@/lib/validation/platform-settings";
import { PLANS, PLAN_ORDER } from "@/lib/subscriptions/plans";
import { formatBDT } from "@/lib/money";

/**
 * Developer Panel — Settings (professional pass, owner 2026-12-19).
 * The two numbers the platform runs on; every change is audit-logged.
 * Plan prices are shown from PLANS (single source of truth) and are
 * not editable here.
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
  const settings = await listPlatformSettings();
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

      <AdminSection title="Plan prices (fixed)">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {PLAN_ORDER.map((key) => {
            const plan = PLANS[key];
            return (
              <Card key={key}>
                <CardContent className="p-4">
                  <p className="text-sm font-semibold">{plan.name}</p>
                  <p className="mt-1 text-xl font-bold tabular-nums">
                    {plan.priceNote ? (
                      <span className="text-xs font-medium text-muted-foreground">
                        from{" "}
                      </span>
                    ) : null}
                    {formatBDT(plan.priceMonthly)}
                    <span className="text-xs font-medium text-muted-foreground">
                      /month
                    </span>
                  </p>
                </CardContent>
              </Card>
            );
          })}
        </div>
        <p className="mt-3 text-xs text-muted-foreground">
          Manual payments: bKash, Nagad, bank transfer.
        </p>
      </AdminSection>
    </div>
  );
}
