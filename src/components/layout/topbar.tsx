"use client";

import { Menu, UserRound } from "lucide-react";
import { LanguageToggle } from "@/components/layout/language-toggle";
import { LogoutButton } from "@/components/layout/logout-button";
import { useLanguage } from "@/lib/i18n/language-context";
import { Badge } from "@/components/ui/badge";

export function TopBar({
  onMenuClick,
  userEmail,
}: {
  onMenuClick: () => void;
  /** Signed-in user's email (from the server layout guard). Null = guest preview. */
  userEmail?: string | null;
}) {
  const { t } = useLanguage();

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b bg-background/95 px-4 backdrop-blur sm:px-6">
      <button
        type="button"
        onClick={onMenuClick}
        aria-label={t.common.menu}
        className="rounded-md p-2 text-muted-foreground hover:bg-muted lg:hidden"
      >
        <Menu className="size-5" aria-hidden="true" />
      </button>

      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">{t.appName}</p>
        <p className="truncate text-xs text-muted-foreground">{t.tagline}</p>
      </div>

      <LanguageToggle />

      {userEmail ? (
        <LogoutButton email={userEmail} />
      ) : (
        <button
          type="button"
          disabled
          title={t.common.guestPreview}
          className="flex items-center gap-2 rounded-md border px-2.5 py-1.5 text-sm text-muted-foreground disabled:cursor-not-allowed disabled:opacity-70"
        >
          <span className="flex size-7 items-center justify-center rounded-full bg-muted">
            <UserRound className="size-4" aria-hidden="true" />
          </span>
          <span className="hidden sm:inline">{t.common.guestPreview}</span>
          <Badge variant="muted" className="hidden md:inline-flex">
            {t.common.phaseLabel} 2
          </Badge>
        </button>
      )}
    </header>
  );
}
