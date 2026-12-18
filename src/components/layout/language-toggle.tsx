"use client";

import { useRouter } from "next/navigation";
import { LOCALES } from "@/lib/i18n/dictionary";
import { useLanguage } from "@/lib/i18n/language-context";
import { cn } from "@/lib/utils";

/**
 * Bangla / English toggle as a segmented pill, like the sample the
 * user sent (2026-12-09): both languages always visible — বাংলা
 * and EN — the active one a dark filled pill, the other plain text.
 * Switches UI labels only — never medicine names. setLocale updates
 * client components instantly and writes the cookie;
 * router.refresh() re-renders the server parts in the new language
 * too, so the whole page flips at once instead of only the forms.
 *
 * Both buttons show on phones too (user, 2026-12-09, sample):
 * the old one-button-on-phones rule (2026-12-04, brand squeezed
 * to "FL...") is gone — the pill is compact enough as it is.
 * The old E-over-B mark now lives only in the Settings hub's
 * Preferences card, not in this toggle.
 */
export function LanguageToggle() {
  const { locale, setLocale, t } = useLanguage();
  const router = useRouter();

  return (
    <div
      className="flex items-center gap-0.5 rounded-full bg-muted p-0.5"
      role="group"
      aria-label={t.common.language}
    >
      {LOCALES.map((item) => (
        <button
          key={item.code}
          type="button"
          onClick={() => {
            setLocale(item.code);
            router.refresh();
          }}
          aria-pressed={locale === item.code}
          aria-label={item.label}
          className={cn(
            "rounded-full px-1.5 py-0.5 text-[10px] font-semibold leading-4 transition-colors",
            locale === item.code
              ? "bg-foreground text-background"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {item.shortLabel}
        </button>
      ))}
    </div>
  );
}
