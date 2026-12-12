"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import { Check, Monitor, Moon, Sun } from "lucide-react";
import { useLanguage } from "@/lib/i18n/language-context";
import {
  applyThemePreference,
  getServerThemeSnapshot,
  getThemeSnapshot,
  subscribeTheme,
  THEME_PREFERENCES,
  type ThemePreference,
} from "@/lib/theme";

const PREFERENCE_ICONS: Record<
  ThemePreference,
  typeof Sun
> = {
  light: Sun,
  dark: Moon,
  system: Monitor,
};

/**
 * Theme menu for the header: Light / Dark / System, like the
 * PharmaTrack sample the user sent (2026-12-11). The button stays
 * a compact icon (the current preference's icon) so the phone
 * header does not grow; tapping it opens the small menu. The theme
 * is a `.dark` class on <html> (see globals.css), applied through
 * the external theme store (src/lib/theme.ts) and saved, so the
 * root layout's inline script can apply it before first paint on
 * the next visit. System follows the OS live; no stored choice
 * defaults to light, as before System existed.
 */
export function ThemeToggle() {
  const { t } = useLanguage();
  const { preference } = useSyncExternalStore(
    subscribeTheme,
    getThemeSnapshot,
    getServerThemeSnapshot,
  );
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);

  const labels: Record<ThemePreference, string> = {
    light: t.common.lightTheme,
    dark: t.common.darkTheme,
    system: t.common.systemTheme,
  };
  const CurrentIcon = PREFERENCE_ICONS[preference];

  function choose(next: ThemePreference) {
    applyThemePreference(next);
    setOpen(false);
    buttonRef.current?.focus();
  }

  return (
    <span className="relative inline-flex shrink-0">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((value) => !value)}
        onKeyDown={(event) => {
          if (event.key === "Escape") setOpen(false);
        }}
        aria-label={t.common.theme}
        title={t.common.theme}
        aria-haspopup="menu"
        aria-expanded={open}
        className="shrink-0 rounded-md p-1.5 text-muted-foreground hover:bg-muted sm:p-2"
      >
        <CurrentIcon className="size-5" aria-hidden="true" />
      </button>

      {open ? (
        <>
          {/* Tap elsewhere to close (same pattern as the connection
              badge tooltip). */}
          <button
            type="button"
            tabIndex={-1}
            aria-hidden="true"
            onClick={() => setOpen(false)}
            className="fixed inset-0 z-40 cursor-default"
          />
          <span
            role="menu"
            aria-label={t.common.theme}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                setOpen(false);
                buttonRef.current?.focus();
              }
            }}
            className="absolute right-0 top-full z-50 mt-1 block min-w-44 rounded-xl border bg-background p-1 shadow-lg"
          >
            {THEME_PREFERENCES.map((option) => {
              const Icon = PREFERENCE_ICONS[option];
              const selected = option === preference;
              return (
                <button
                  key={option}
                  type="button"
                  role="menuitemradio"
                  aria-checked={selected}
                  onClick={() => choose(option)}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm hover:bg-muted"
                >
                  <Icon
                    className="size-4 shrink-0 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <span className="min-w-0 flex-1">{labels[option]}</span>
                  {selected ? (
                    <Check
                      className="size-4 shrink-0"
                      aria-hidden="true"
                    />
                  ) : null}
                </button>
              );
            })}
          </span>
        </>
      ) : null}
    </span>
  );
}
