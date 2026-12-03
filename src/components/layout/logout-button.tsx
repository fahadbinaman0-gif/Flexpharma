"use client";

import { useTransition } from "react";
import Image from "next/image";
import { LogOut } from "lucide-react";
import { signOutAction } from "@/lib/server/auth-actions";
import { useLanguage } from "@/lib/i18n/language-context";

/** Signed-in user menu action: calls the server sign-out action. */
export function LogoutButton({
  email,
  displayName,
  avatarUrl,
}: {
  email: string;
  /** Shown instead of the email when set — the pharmacy name in the
   * app shell. The email stays as the hover title. */
  displayName?: string | null;
  /** Signed-in user's profile photo (My account). Shown with
   * next/image; the remote pattern for the avatars bucket lives in
   * next.config.ts. When no photo is set, no image renders. */
  avatarUrl?: string | null;
}) {
  const { t } = useLanguage();
  const [isPending, startTransition] = useTransition();

  return (
    <button
      type="button"
      disabled={isPending}
      onClick={() => startTransition(() => signOutAction())}
      title={email}
      className="flex items-center gap-2 rounded-md border px-2.5 py-1.5 text-sm text-muted-foreground hover:bg-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-70"
    >
      {avatarUrl ? (
        <Image
          src={avatarUrl}
          alt=""
          width={28}
          height={28}
          className="size-7 shrink-0 rounded-full object-cover"
        />
      ) : null}
      <span className="hidden max-w-40 truncate sm:inline">
        {displayName ?? email}
      </span>
      <LogOut className="size-4" aria-hidden="true" />
      <span className="hidden md:inline">{t.common.logout}</span>
    </button>
  );
}
