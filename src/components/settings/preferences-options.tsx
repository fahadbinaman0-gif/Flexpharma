"use client";

import { useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { Check, Monitor, Moon, Sun } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { LOCALES } from "@/lib/i18n/dictionary";
import { useLanguage } from "@/lib/i18n/language-context";
import {
  applyThemePreference,
  getServerThemeSnapshot,
  getThemeSnapshot,
  subscribeTheme,
  THEME_PREFERENCES,
  type ThemePreference,
} from "@/lib/theme";
import { cn } from "@/lib/utils";

const THEME_ICONS: Record<ThemePreference, typeof Sun> = {
  light: Sun,
  dark: Moon,
  system: Monitor,
};

/**
 * Settings → Preferences options (owner, 2026-12-17: professional
 * section, not one stretched pill in an empty card). Two groups in
 * the compact hub-row style — icon in a tinted square, title,
 * check on the active choice:
 * - Language: English / বাংলা rows; same mechanism as the header
 *   pill (setLocale writes the cookie, router.refresh flips the
 *   server parts too).
 * - Theme: Light / Dark / System rows; same store as the header
 *   theme menu (src/lib/theme.ts), header toggle stays.
 * Both persist exactly as before — no new settings invented.
 */
export function PreferencesOptions() {
  const { locale, setLocale, t } = useLanguage();
  const router = useRouter();
  const { preference } = useSyncExternalStore(
    subscribeTheme,
    getThemeSnapshot,
    getServerThemeSnapshot,
  );

  const themeLabels: Record<ThemePreference, string> = {
    light: t.common.lightTheme,
    dark: t.common.darkTheme,
    system: t.common.systemTheme,
  };

  return (
    <div className="space-y-6">
      <section aria-label={t.common.language}>
        <h2 className="mb-2.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {t.common.language}
        </h2>
        <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label={t.common.language}>
          {LOCALES.map((item) => {
            const selected = locale === item.code;
            return (
              <button
                key={item.code}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => {
                  setLocale(item.code);
                  router.refresh();
                }}
                className="rounded-2xl text-left outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2"
              >
                <Card
                  className={cn(
                    "h-full transition-all hover:-translate-y-0.5 hover:shadow-lg active:translate-y-0",
                    selected && "border-brand-600",
                  )}
                >
                  <CardContent className="flex items-center gap-3.5 p-4">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-xs font-bold text-brand-700 dark:bg-brand-950/60 dark:text-brand-300">
                      {item.shortLabel}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-[15px] font-medium">
                      {item.label}
                    </span>
                    {selected ? (
                      <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-brand-600 text-white">
                        <Check className="size-4" aria-hidden="true" />
                      </span>
                    ) : (
                      <span className="size-6 shrink-0 rounded-full border" aria-hidden="true" />
                    )}
                  </CardContent>
                </Card>
              </button>
            );
          })}
        </div>
      </section>

      <section aria-label={t.common.theme}>
        <h2 className="mb-2.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {t.common.theme}
        </h2>
        <div className="grid gap-3 sm:grid-cols-3" role="radiogroup" aria-label={t.common.theme}>
          {THEME_PREFERENCES.map((option) => {
            const Icon = THEME_ICONS[option];
            const selected = option === preference;
            return (
              <button
                key={option}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => applyThemePreference(option)}
                className="rounded-2xl text-left outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2"
              >
                <Card
                  className={cn(
                    "h-full transition-all hover:-translate-y-0.5 hover:shadow-lg active:translate-y-0",
                    selected && "border-brand-600",
                  )}
                >
                  <CardContent className="flex items-center gap-3.5 p-4">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700 dark:bg-brand-950/60 dark:text-brand-300">
                      <Icon className="size-5" aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1 truncate text-[15px] font-medium">
                      {themeLabels[option]}
                    </span>
                    {selected ? (
                      <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-brand-600 text-white">
                        <Check className="size-4" aria-hidden="true" />
                      </span>
                    ) : (
                      <span className="size-6 shrink-0 rounded-full border" aria-hidden="true" />
                    )}
                  </CardContent>
                </Card>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
