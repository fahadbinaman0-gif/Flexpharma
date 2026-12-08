"use client";

import Link from "next/link";
import Image from "next/image";
import { UserRound } from "lucide-react";
import { ConnectionBadge } from "@/components/layout/connection-badge";
import { useLanguage } from "@/lib/i18n/language-context";

/**
 * Top-bar account menu: the profile photo (and pharmacy name) is a
 * link to the pharmacy profile (Settings), and the connection badge
 * sits beside it. Log out left the top bar (user, 2026-12-08):
 * Owners sign out from Settings, Managers and Staff from the
 * sidebar, and the Developer Panel keeps its own button in its
 * header — the badge took the freed space. The pharmacy name hides
 * below md so the badge still fits the user's ~640px phone top bar.
 */
export function AccountMenu({
  email,
  displayName,
  avatarUrl,
  profileHref = "/settings/profile",
}: {
  email: string;
  /** Shown instead of the email when set — the pharmacy name in the
   * app shell. */
  displayName?: string | null;
  /** Signed-in user's profile photo (My account). Shown with
   * next/image; the remote pattern for the avatars bucket lives in
   * next.config.ts. When no photo is set, a user icon renders. */
  avatarUrl?: string | null;
  /** Where the photo links: the pharmacy profile in the app shell,
   * the panel home in the Developer Panel (a platform admin has no
   * pharmacy profile). */
  profileHref?: string;
}) {
  const { t } = useLanguage();

  return (
    <div className="flex items-center gap-1.5">
      <Link
        href={profileHref}
        aria-label={t.pages.settings.profileTitle}
        title={t.pages.settings.profileTitle}
        className="flex items-center gap-2 rounded-md border px-2 py-1.5 text-sm text-muted-foreground hover:bg-muted hover:text-foreground sm:px-2.5"
      >
        {avatarUrl ? (
          <Image
            src={avatarUrl}
            alt=""
            width={28}
            height={28}
            className="size-7 shrink-0 rounded-full object-cover"
          />
        ) : (
          <span className="flex size-7 items-center justify-center rounded-full bg-muted">
            <UserRound className="size-4" aria-hidden="true" />
          </span>
        )}
        <span className="hidden max-w-40 truncate md:inline">
          {displayName ?? email}
        </span>
      </Link>
      <ConnectionBadge />
    </div>
  );
}
