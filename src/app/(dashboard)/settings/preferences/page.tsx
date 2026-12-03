import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { LanguageToggle } from "@/components/layout/language-toggle";
import { BackToSettingsLink } from "@/components/settings/back-to-settings-link";
import { getServerDictionary } from "@/lib/i18n/server";

/**
 * Settings sub-page — preferences (language). Owner only; the
 * settings layout enforces settings.manage before this renders.
 */
export default async function SettingsPreferencesPage() {
  const t = await getServerDictionary();

  return (
    <div>
      <BackToSettingsLink />
      <PageHeader
        title={t.pages.settings.preferencesTitle}
        description={t.pages.settings.preferencesDescription}
      />
      <Card>
        <CardContent className="pt-6">
          <LanguageToggle />
        </CardContent>
      </Card>
    </div>
  );
}
