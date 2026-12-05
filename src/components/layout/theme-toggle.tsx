"use client";

import { useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";
import { useLanguage } from "@/lib/i18n/language-context";
import {
  getServerThemeSnapshot,
  getThemeSnapshot,
  subscribeTheme,
  toggleTheme,
} from "@/lib/theme";

/**
 * Light/dark theme toggle for the header. The theme is a `.dark`
 * class on <html> (see globals.css): the toggle flips it through
 * the external theme store (src/lib/theme.ts) and the choice is
 * saved, so the root layout's inline script can apply it before
 * first paint on the next visit. Default is light.
 */
export function ThemeToggle() {
  const { t } = useLanguage();
  const theme = useSyncExternalStore(
    subscribeTheme,
    getThemeSnapshot,
    getServerThemeSnapshot,
  );
  const isDark = theme === "dark";

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isDark ? t.common.lightTheme : t.common.darkTheme}
      title={isDark ? t.common.lightTheme : t.common.darkTheme}
      aria-pressed={isDark}
      className="shrink-0 rounded-md p-1.5 text-muted-foreground hover:bg-muted sm:p-2"
    >
      {isDark ? (
        <Sun className="size-5" aria-hidden="true" />
      ) : (
        <Moon className="size-5" aria-hidden="true" />
      )}
    </button>
  );
}
