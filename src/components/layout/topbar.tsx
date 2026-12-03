"use client";

import Link from "next/link";
import Image from "next/image";
import { Menu, UserRound } from "lucide-react";
import { LanguageToggle } from "@/components/layout/language-toggle";
import { LogoutButton } from "@/components/layout/logout-button";
import { useLanguage } from "@/lib/i18n/language-context";

export function TopBar({
  onMenuClick,
  userEmail,
  pharmacyName,
  avatarUrl,
}: {
  onMenuClick: () => void;
  /** Signed-in user's email (from the server layout guard). Null = guest preview. */
  userEmail?: string | null;
  /** Pharmacy name shown in the account button instead of the email. */
  pharmacyName?: string | null;
  /** Signed-in user's profile photo, shown in the account button. */
  avatarUrl?: string | null;
}) {
  const { t } = useLanguage();

  return (
    <header className="flex min-h-16 items-center gap-3 border-b bg-background/95 px-4 py-2 backdrop-blur sm:px-6">
      <button
        type="button"
        onClick={onMenuClick}
        aria-label={t.common.menu}
        className="rounded-md p-2 text-muted-foreground hover:bg-muted lg:hidden"
      >
        <Menu className="size-5" aria-hidden="true" />
      </button>

      <Link
        href="/dashboard"
        className="flex min-w-0 flex-1 items-center gap-2.5 rounded-md"
      >
        <Image
          src="/flexpharma-mark.png"
          alt="Flexpharma logo"
          width={36}
          height={36}
          className="size-9 shrink-0 rounded-md"
        />
        <span className="min-w-0 flex-1 leading-tight">
          <span className="block truncate text-sm font-semibold">
            {t.appName}
          </span>
          <span className="block text-xs leading-snug text-muted-foreground">
            {t.tagline}
          </span>
        </span>
      </Link>

      <LanguageToggle />

      {userEmail ? (
        <LogoutButton
          email={userEmail}
          displayName={pharmacyName}
          avatarUrl={avatarUrl}
        />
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
        </button>
      )}
    </header>
  );
}
