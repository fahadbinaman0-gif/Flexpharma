import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { PlatformSettingForm } from "@/components/admin/platform-setting-form";
import { listPlatformSettings } from "@/lib/server/platform-admin";
import { settingRange } from "@/lib/validation/platform-settings";

/**
 * Developer Panel — Settings (Step 5).
 * The two numbers the platform actually runs on: how long a new
 * pharmacy's trial lasts, and how long a verified payment keeps a
 * subscription active. Every change is written to the audit log.
 * Plan prices are NOT editable here — they are a Phase 8 decision.
 */
const SETTING_META = [
  {
    key: "trial_days" as const,
    label: "Trial length",
    description:
      "How many days a new pharmacy's free trial lasts (Starter plan). Applies to pharmacies created after the change.",
  },
  {
    key: "subscription_period_days" as const,
    label: "Paid period",
    description:
      "How many days a verified payment keeps a subscription active. Applies to payments verified after the change.",
  },
] as const;

export default async function AdminSettingsPage() {
  const settings = await listPlatformSettings();
  const byKey = new Map(settings.map((row) => [row.key, row.value]));

  return (
    <div>
      <PageHeader
        title="Settings"
        description="Platform settings. Every change is written to the audit log."
      />

      <Card>
        <CardContent className="pt-6">
          {SETTING_META.map((meta) => {
            const value = byKey.get(meta.key);
            const range = settingRange(meta.key);
            return (
              <PlatformSettingForm
                key={meta.key}
                settingKey={meta.key}
                label={meta.label}
                description={meta.description}
                value={typeof value === "number" ? value : 0}
                min={range.min}
                max={range.max}
              />
            );
          })}
        </CardContent>
      </Card>

      <h2 className="mb-3 mt-8 text-base font-semibold">Fixed for now</h2>
      <Card>
        <CardContent className="pt-6 text-sm leading-relaxed text-muted-foreground">
          <p>
            Plan prices (Starter ৳499, Standard ৳799, Professional ৳1,499,
            Business ৳2,499+ per month) are the Phase 8 proposal — not
            market-validated — and are not editable here. Payment methods
            accepted for manual verification are bKash, Nagad and bank
            transfer. Changing prices or methods is a Phase 8 decision.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
