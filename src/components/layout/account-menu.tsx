"use client";

import { useTransition } from "react";
import Link from "next/link";
import Image from "next/image";
import { LogOut, UserRound } from "lucide-react";
import { signOutAction } from "@/lib/server/auth-actions";
import { useLanguage } from "@/lib/i18n/language-context";

/**
 * Top-bar account menu: the profile photo (and pharmacy name) is a
 * link to the pharmacy profile (Settings), and log out is a separate
 * button beside it. Tapping the photo used to sign the user out,
 * because the whole chip was one logout button.
 */
export function AccountMenu({
  email,
  displayName,
  avatarUrl,
  profileHref = "/settings/profile",
}: {
  email: string;
  /** Shown instead of the email when set — the pharmacy name in the
   * app shell. The email stays as the hover title of the log-out
   * button. */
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
  const [isPending, startTransition] = useTransition();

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
        <span className="hidden max-w-40 truncate sm:inline">
          {displayName ?? email}
        </span>
      </Link>
      <button
        type="button"
        disabled={isPending}
        onClick={() => startTransition(() => signOutAction())}
        title={email}
        aria-label={t.common.logout}
        className="flex items-center gap-1.5 rounded-md border px-2 py-1.5 text-sm text-muted-foreground hover:bg-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-70 sm:px-2.5"
      >
        <LogOut className="size-4" aria-hidden="true" />
        <span className="hidden md:inline">{t.common.logout}</span>
      </button>
    </div>
  );
}
