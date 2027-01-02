import { BackLink } from "@/components/layout/back-link";
import { getServerDictionary } from "@/lib/i18n/server";

/**
 * Back button shown at the top of every Settings sub-page, returning
 * to the Settings hub — the shared circular arrow-only button used
 * app-wide (owner, 2026-12-31).
 */
export async function BackToSettingsLink() {
  const t = await getServerDictionary();
  return <BackLink href="/settings" label={t.pages.settings.backToSettings} />;
}
