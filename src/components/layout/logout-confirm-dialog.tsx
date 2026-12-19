"use client";

import { useEffect } from "react";
import { LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/lib/i18n/language-context";

/**
 * Logout confirmation (owner, 2026-12-19): tapping Log out used to
 * sign out at once, so one wrong tap ended the session. Every Log
 * out entry (Settings hub, profile menu, sidebar) now opens this
 * dialog first — only the red Log out button signs out; Cancel,
 * Escape and tapping outside close it and stay signed in.
 */
export function LogoutConfirmDialog({
  open,
  pending,
  onClose,
  onConfirm,
}: {
  open: boolean;
  pending: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const { t } = useLanguage();

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !pending) onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, pending, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4"
      role="alertdialog"
      aria-modal="true"
      aria-label={t.common.logoutConfirmTitle}
    >
      <button
        type="button"
        tabIndex={-1}
        aria-hidden="true"
        onClick={() => {
          if (!pending) onClose();
        }}
        className="absolute inset-0 cursor-default bg-black/40"
      />
      <div className="relative w-full max-w-sm rounded-2xl bg-background p-5 shadow-[0_8px_30px_-12px_rgb(10_43_67/0.25)]">
        <span className="flex size-11 items-center justify-center rounded-xl bg-gradient-to-br from-red-50 to-red-100/70 text-red-700 ring-1 ring-inset ring-red-100 dark:from-red-950/60 dark:to-red-900/40 dark:text-red-300 dark:ring-red-900">
          <LogOut className="size-5" aria-hidden="true" />
        </span>
        <h2 className="mt-3 text-base font-semibold">
          {t.common.logoutConfirmTitle}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {t.common.logoutConfirmBody}
        </p>
        <div className="mt-5 grid grid-cols-2 gap-2.5">
          <Button
            type="button"
            variant="secondary"
            autoFocus
            disabled={pending}
            onClick={onClose}
          >
            {t.common.cancel}
          </Button>
          <Button
            type="button"
            variant="destructive"
            disabled={pending}
            onClick={onConfirm}
          >
            <LogOut aria-hidden="true" />
            {t.common.logout}
          </Button>
        </div>
      </div>
    </div>
  );
}
