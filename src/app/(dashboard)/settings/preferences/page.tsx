import { PageHeader } from "@/components/layout/page-header";
import { BackToSettingsLink } from "@/components/settings/back-to-settings-link";
import { PreferencesOptions } from "@/components/settings/preferences-options";
import { getServerDictionary } from "@/lib/i18n/server";

/**
 * Settings sub-page — preferences (language + theme). Owner only;
 * the settings layout enforces settings.manage before this renders.
 */
export default async function SettingsPreferencesPage() {
  const t = await getServerDictionary();

  return (
    <div>
      <BackToSettingsLink />
      <PageHeader title={t.pages.settings.preferencesTitle} />
      <PreferencesOptions />
    </div>
  );
}
