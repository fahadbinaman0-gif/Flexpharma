"use client";

import Link from "next/link";
import Image from "next/image";
import { UserRound } from "lucide-react";
import { ConnectionBadge } from "@/components/layout/connection-badge";
import { useLanguage } from "@/lib/i18n/language-context";

/**
 * Top-bar account menu: a circular profile button, like the sample
 * the user sent (2026-12-09) — the profile photo in a round button
 * when one is set, otherwise a dark circle with a white user icon.
 * It links to the pharmacy profile (Settings); the connection badge
 * sits beside it. No name: the sample shows just the circle, so the
 * pharmacy name left the top bar (it still shows in Settings →
 * Owners sign out from Settings, Managers and Staff from the
 * sidebar, and the Developer Panel keeps its own button in its
 * header — the badge took the freed space.
 */
export function AccountMenu({
  avatarUrl,
  profileHref = "/settings/profile",
}: {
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
        className="flex size-9 shrink-0 items-center justify-center rounded-full"
      >
        {avatarUrl ? (
          <Image
            src={avatarUrl}
            alt=""
            width={36}
            height={36}
            className="size-9 rounded-full object-cover"
          />
        ) : (
          <span className="flex size-9 items-center justify-center rounded-full bg-foreground text-background">
            <UserRound className="size-5" aria-hidden="true" />
          </span>
        )}
      </Link>
      <ConnectionBadge />
    </div>
  );
}
