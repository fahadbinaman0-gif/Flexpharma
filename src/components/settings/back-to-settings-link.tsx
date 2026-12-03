import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { getServerDictionary } from "@/lib/i18n/server";

/**
 * Back link shown at the top of every Settings sub-page, returning
 * to the Settings hub.
 */
export async function BackToSettingsLink() {
  const t = await getServerDictionary();
  return (
    <Link
      href="/settings"
      className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-brand-700"
    >
      <ChevronLeft className="size-4" aria-hidden="true" />
      {t.pages.settings.backToSettings}
    </Link>
  );
}
