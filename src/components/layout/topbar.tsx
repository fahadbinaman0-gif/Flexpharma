"use client";

import Link from "next/link";
import Image from "next/image";
import { Menu, UserRound } from "lucide-react";
import { LanguageToggle } from "@/components/layout/language-toggle";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { FullscreenButton } from "@/components/layout/fullscreen-button";
import { AccountMenu } from "@/components/layout/account-menu";
import { NotificationBell } from "@/components/layout/notification-bell";
import { GlobalSearch } from "@/components/layout/global-search";
import { useLanguage } from "@/lib/i18n/language-context";
import type { HeaderNotification } from "@/lib/notifications";
import type { Permission } from "@/lib/server/permissions";

export function TopBar({
  onMenuClick,
  userEmail,
  avatarUrl,
  isFullscreen,
  onFullscreenToggle,
  allowedPermissions,
  sampleNotifications,
}: {
  onMenuClick: () => void;
  /** Signed-in user's email (from the server layout guard). Null = guest preview. */
  userEmail?: string | null;
  /** Signed-in user's profile photo, shown in the account button. */
  avatarUrl?: string | null;
  /** True while the browser is in full screen (Esc exits too). */
  isFullscreen: boolean;
  /** Toggles the browser's full screen on the whole page. */
  onFullscreenToggle: () => void;
  /** Permissions the role may use — shapes global search groups. */
  allowedPermissions?: Permission[];
  /** Sample bell alerts for screenshot harnesses only. */
  sampleNotifications?: HeaderNotification[];
}) {
  const { t } = useLanguage();

  return (
    <header className="flex min-h-16 items-center gap-1 border-b bg-background/95 px-3 py-2 backdrop-blur sm:gap-3 sm:px-6">
      <button
        type="button"
        onClick={onMenuClick}
        aria-label={t.common.menu}
        className="rounded-md p-1.5 text-muted-foreground hover:bg-muted sm:p-2 lg:hidden"
      >
        <Menu className="size-5" aria-hidden="true" />
      </button>

      {/* No online/offline badge in the header (owner, 2026-12-16):
          it sits top-left of the page content instead (app shell),
          and the profile circle is the far-right end here. */}
      {/* shrink-0 + mr-auto, never flex-1 min-w-0: on a 360px phone
          the header items leave this link narrower than the mark,
          and the img max-width:100% then squeezed the logo thin
          while its height stayed 32px (owner, 2026-12-17). */}
      <Link
        href="/dashboard"
        className="mr-auto flex shrink-0 items-center gap-2.5 rounded-md"
      >
        <Image
          src="/flexpharma-mark.png"
          alt="Flexpharma logo"
          width={36}
          height={36}
          // A touch smaller on a phone (32px instead of 36px): with
          // the single-button language toggle and the tighter
          // spacing, the mark fits beside the full name on a 360px
          // phone. It was hidden below sm for one deploy and the
          // user said the header looked empty without it (2026-12-04)
          // — the mark stays on every screen.
          className="size-8 max-w-none shrink-0 rounded-md object-contain sm:size-9"
        />
        <span className="hidden max-w-48 leading-tight sm:block">
          <span className="block truncate text-sm font-semibold">
            {t.appName}
          </span>
          {/* The tagline wraps to four lines on a phone and squeezes
              the name to "FL..." — hide it below sm, and keep it to
              one line (truncated) from sm up. */}
          <span className="hidden truncate text-xs leading-snug text-muted-foreground sm:block">
            {t.tagline}
          </span>
        </span>
      </Link>

      <GlobalSearch allowedPermissions={allowedPermissions} />
      <FullscreenButton
        isFullscreen={isFullscreen}
        onToggle={onFullscreenToggle}
      />
      <ThemeToggle />
      <LanguageToggle />
      {/* Notification bell beside the profile (owner, 2026-12-17);
          profile circle stays the far-right end. */}
      {userEmail ? (
        <NotificationBell initialAlerts={sampleNotifications} />
      ) : null}

      {userEmail ? (
        <AccountMenu
          avatarUrl={avatarUrl}
          // Settings (and the pharmacy profile inside it) is
          // Owner-only; Managers and Staff get Sign out only.
          profileHref={
            allowedPermissions?.includes("settings.manage")
              ? "/settings/profile"
              : null
          }
          settingsHref={
            allowedPermissions?.includes("settings.manage")
              ? "/settings"
              : null
          }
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
