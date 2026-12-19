"use client";

import { useRef, useState, useTransition } from "react";
import Link from "next/link";
import Image from "next/image";
import { LogOut, Settings, UserRound } from "lucide-react";
import { LogoutConfirmDialog } from "@/components/layout/logout-confirm-dialog";
import { useLanguage } from "@/lib/i18n/language-context";
import { signOutAction } from "@/lib/server/auth-actions";

/**
 * Top-bar account menu (user, 2026-12-12, PharmaTrack sample): the
 * circular profile button — photo when one is set, otherwise a dark
 * circle with a white user icon — opens a small dropdown instead of
 * linking straight to the pharmacy profile, so Settings and Sign
 * out are one tap away. Menu order: Profile, Settings, Sign out
 * (red). Profile/Settings only appear when the caller passes an
 * href: Settings is Owner-only, so Managers and Staff (who have no
 * profile page either — every settings page sits behind the same
 * Owner-only layout) get Sign out only, never a dead link. The connection badge
 * moved to the left of the header (owner, 2026-12-16) so the
 * profile circle is the far-right end. Sign out also stays in
 * the Settings hub (Owner) and the sidebar (Manager/Staff).
 */
export function AccountMenu({
  avatarUrl,
  profileHref = null,
  settingsHref = null,
}: {
  /** Signed-in user's profile photo (My account). Shown with
   * next/image; the remote pattern for the avatars bucket lives in
   * next.config.ts. When no photo is set, a user icon renders. */
  avatarUrl?: string | null;
  /** Profile page for the menu's Profile item; null hides it. */
  profileHref?: string | null;
  /** Settings hub for the menu's Settings item; null hides it
   * (Manager/Staff cannot open Settings). */
  settingsHref?: string | null;
}) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const buttonRef = useRef<HTMLButtonElement>(null);

  function close() {
    setOpen(false);
  }

  const itemClassName =
    "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm hover:bg-muted";

  return (
    <div className="flex items-center gap-1.5">
      <span className="relative inline-flex shrink-0">
        <button
          ref={buttonRef}
          type="button"
          onClick={() => setOpen((value) => !value)}
          onKeyDown={(event) => {
            if (event.key === "Escape") close();
          }}
          aria-label={t.common.profile}
          title={t.common.profile}
          aria-haspopup="menu"
          aria-expanded={open}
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
        </button>

        {open ? (
          <>
            {/* Tap elsewhere to close (same pattern as the theme menu). */}
            <button
              type="button"
              tabIndex={-1}
              aria-hidden="true"
              onClick={close}
              className="fixed inset-0 z-40 cursor-default"
            />
            <span
              role="menu"
              aria-label={t.common.profile}
              onKeyDown={(event) => {
                if (event.key === "Escape") {
                  close();
                  buttonRef.current?.focus();
                }
              }}
              className="absolute right-0 top-full z-50 mt-1 block min-w-44 rounded-xl border bg-background p-1 shadow-lg"
            >
              {profileHref ? (
                <Link
                  href={profileHref}
                  role="menuitem"
                  onClick={close}
                  className={itemClassName}
                >
                  <UserRound
                    className="size-4 shrink-0 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <span className="min-w-0 flex-1">{t.common.profile}</span>
                </Link>
              ) : null}
              {settingsHref ? (
                <Link
                  href={settingsHref}
                  role="menuitem"
                  onClick={close}
                  className={itemClassName}
                >
                  <Settings
                    className="size-4 shrink-0 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <span className="min-w-0 flex-1">{t.nav.settings}</span>
                </Link>
              ) : null}
              <button
                type="button"
                role="menuitem"
                disabled={isPending}
                onClick={() => {
                  close();
                  setConfirmOpen(true);
                }}
                className={`${itemClassName} text-red-600 disabled:cursor-not-allowed disabled:opacity-70 dark:text-red-400`}
              >
                <LogOut className="size-4 shrink-0" aria-hidden="true" />
                <span className="min-w-0 flex-1">{t.common.logout}</span>
              </button>
            </span>
          </>
        ) : null}
      </span>
      <LogoutConfirmDialog
        open={confirmOpen}
        pending={isPending}
        onClose={() => setConfirmOpen(false)}
        onConfirm={() => startTransition(() => signOutAction())}
      />
    </div>
  );
}
