import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { ChangePasswordForm } from "@/components/settings/change-password-form";
import { BackToSettingsLink } from "@/components/settings/back-to-settings-link";
import { getServerDictionary } from "@/lib/i18n/server";

/**
 * Settings sub-page — change password. Owner only; the settings
 * layout enforces settings.manage before this renders. The user
 * proves the current password first; no email round trip.
 */
export default async function SettingsPasswordPage() {
  const t = await getServerDictionary();

  return (
    <div>
      <BackToSettingsLink />
      <PageHeader
        title={t.pages.settings.changePasswordTitle}
        description={t.pages.settings.changePasswordDescription}
      />
      <Card>
        <CardContent className="pt-6">
          <ChangePasswordForm />
        </CardContent>
      </Card>
    </div>
  );
}
