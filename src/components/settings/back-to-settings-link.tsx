import { BackLink } from "@/components/layout/back-link";
import { getServerDictionary } from "@/lib/i18n/server";

/**
 * Back button shown at the top of every Settings sub-page, returning
 * to the Settings hub — the shared professional pill (owner,
 * 2026-12-19).
 */
export async function BackToSettingsLink() {
  const t = await getServerDictionary();
  return <BackLink href="/settings" label={t.pages.settings.backToSettings} />;
}
