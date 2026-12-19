"use client";

import { useState, useTransition } from "react";
import { LogOut } from "lucide-react";
import { LogoutConfirmDialog } from "@/components/layout/logout-confirm-dialog";
import { signOutAction } from "@/lib/server/auth-actions";
import { useLanguage } from "@/lib/i18n/language-context";
import { cn } from "@/lib/utils";

/**
 * The one sign-out button (user, 2026-12-08): log out left the top
 * bar, so this is used in the sidebar (Manager and Staff — they
 * cannot open Settings) and the Developer Panel header. Callers pass
 * the styling; the label hides when showLabel is false (the
 * collapsed sidebar rail shows the icon only).
 */
export function LogoutButton({
  className,
  showLabel = true,
}: {
  className?: string;
  showLabel?: boolean;
}) {
  const { t } = useLanguage();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [isPending, startTransition] = useTransition();

  return (
    <>
    <button
      type="button"
      disabled={isPending}
      onClick={() => setConfirmOpen(true)}
      title={t.common.logout}
      aria-label={t.common.logout}
      className={cn(
        "flex items-center gap-2 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-70",
        className,
      )}
    >
      <LogOut className="size-4 shrink-0" aria-hidden="true" />
      {showLabel ? <span>{t.common.logout}</span> : null}
    </button>
    <LogoutConfirmDialog
      open={confirmOpen}
      pending={isPending}
      onClose={() => setConfirmOpen(false)}
      onConfirm={() => startTransition(() => signOutAction())}
    />
    </>
  );
}
