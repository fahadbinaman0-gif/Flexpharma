"use client";

import { LanguageMark } from "@/components/layout/language-mark";
import { useRouter } from "next/navigation";
import { LOCALES } from "@/lib/i18n/dictionary";
import { useLanguage } from "@/lib/i18n/language-context";
import { cn } from "@/lib/utils";

/**
 * Bangla / English toggle. Switches UI labels only — never medicine names.
 * setLocale updates client components instantly and writes the cookie;
 * router.refresh() re-renders the server parts in the new language too,
 * so the whole page flips at once instead of only the forms.
 */
export function LanguageToggle() {
  const { locale, setLocale, t } = useLanguage();
  const router = useRouter();

  return (
    <div
      className="flex items-center gap-1 rounded-md border bg-background p-1"
      role="group"
      aria-label={t.common.language}
    >
      <LanguageMark
        className="ml-1 hidden size-4 text-muted-foreground sm:block"
        aria-hidden="true"
      />
      {LOCALES.map((item) => (
        <button
          key={item.code}
          type="button"
          onClick={() => {
            setLocale(item.code);
            router.refresh();
          }}
          aria-pressed={locale === item.code}
          className={cn(
            "rounded px-2 py-1 text-xs font-semibold transition-colors sm:px-2.5",
            // On a phone only the language you would switch TO
            // shows (one button instead of two): the two-button
            // toggle left too little room for the brand name, which
            // was cut to "FL..." (user screenshot 2026-12-04).
            // From sm up both buttons show as before.
            locale === item.code
              ? "hidden bg-primary text-primary-foreground sm:block"
              : "text-muted-foreground hover:bg-muted hover:text-foreground",
          )}
        >
          {item.shortLabel}
        </button>
      ))}
    </div>
  );
}
