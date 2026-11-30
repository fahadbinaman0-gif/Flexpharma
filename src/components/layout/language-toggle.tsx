"use client";

import { Languages } from "lucide-react";
import { LOCALES } from "@/lib/i18n/dictionary";
import { useLanguage } from "@/lib/i18n/language-context";
import { cn } from "@/lib/utils";

/** Bangla / English toggle. Switches UI labels only — never medicine names. */
export function LanguageToggle() {
  const { locale, setLocale, t } = useLanguage();

  return (
    <div
      className="flex items-center gap-1 rounded-md border bg-background p-1"
      role="group"
      aria-label={t.common.language}
    >
      <Languages className="ml-1 size-4 text-muted-foreground" aria-hidden="true" />
      {LOCALES.map((item) => (
        <button
          key={item.code}
          type="button"
          onClick={() => setLocale(item.code)}
          aria-pressed={locale === item.code}
          className={cn(
            "rounded px-2.5 py-1 text-xs font-semibold transition-colors",
            locale === item.code
              ? "bg-primary text-primary-foreground"
              : "text-muted-foreground hover:bg-muted hover:text-foreground",
          )}
        >
          {item.shortLabel}
        </button>
      ))}
    </div>
  );
}
