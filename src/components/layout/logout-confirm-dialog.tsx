"use client";

import { useEffect } from "react";
import { LoaderCircle, LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/lib/i18n/language-context";

/**
 * Logout confirmation (owner, 2026-12-19): tapping Log out used to
 * sign out at once, so one wrong tap ended the session. Every Log
 * out entry (Settings hub, profile menu, sidebar) now opens this
 * dialog first — only the red Log out button signs out; Cancel,
 * Escape and tapping outside close it and stay signed in.
 * Premium restyle (owner, 2026-12-28): blurred backdrop, gradient
 * accent, centred icon tile and taller pill buttons; wording and
 * behaviour unchanged.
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
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [open, pending, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center sm:items-center sm:p-4"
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
        className="absolute inset-0 cursor-default bg-slate-950/50 backdrop-blur-[3px]"
      />
      <div className="relative max-h-[92dvh] w-full min-w-0 max-w-[22rem] overflow-y-auto rounded-t-[1.9rem] border border-white/60 bg-gradient-to-b from-white via-white to-red-50/60 p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-center shadow-[0_28px_70px_-18px_rgb(10_43_67/0.55)] dark:border-white/10 dark:from-slate-900 dark:via-slate-900 dark:to-red-950/30 sm:rounded-[1.9rem] sm:pb-6">
        <span
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-red-500 via-rose-400 to-red-500"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -right-10 -top-10 size-32 rounded-full bg-red-500/10 blur-2xl"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.35] [background-image:radial-gradient(rgb(225_29_72/0.10)_1px,transparent_1px)] [background-size:14px_14px] [mask-image:linear-gradient(to_bottom,black,transparent_45%)]"
        />
        <span
          aria-hidden="true"
          className="relative mx-auto mb-5 block h-1.5 w-12 rounded-full bg-slate-200 dark:bg-white/15 sm:hidden"
        />
        <span className="relative mx-auto flex size-[4.25rem] items-center justify-center rounded-[1.4rem] bg-red-50 ring-1 ring-inset ring-red-100 dark:bg-red-500/10 dark:ring-red-500/20">
          <span className="flex size-14 items-center justify-center rounded-2xl bg-gradient-to-br from-red-500 to-rose-600 text-white shadow-[0_14px_28px_-10px_rgb(225_29_72/0.75),inset_0_1px_0_rgb(255_255_255/0.35)]">
            <LogOut className="size-6" aria-hidden="true" />
          </span>
        </span>
        <h2 className="relative mt-5 text-xl font-bold tracking-tight text-slate-900 dark:text-white">
          {t.common.logoutConfirmTitle}
        </h2>
        <p className="relative mt-1.5 text-sm leading-relaxed text-slate-500 dark:text-slate-400">
          {t.common.logoutConfirmBody}
        </p>
        <div className="relative mt-6 grid grid-cols-2 gap-3">
          <Button
            type="button"
            variant="secondary"
            autoFocus
            disabled={pending}
            onClick={onClose}
            className="h-12 min-w-0 rounded-2xl border border-slate-200 bg-white font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:hover:bg-white/10"
          >
            {t.common.cancel}
          </Button>
          <Button
            type="button"
            variant="destructive"
            disabled={pending}
            onClick={onConfirm}
            className="h-12 min-w-0 rounded-2xl bg-gradient-to-br from-red-500 to-rose-600 font-semibold text-white shadow-[0_12px_24px_-10px_rgb(225_29_72/0.7)] transition hover:from-red-600 hover:to-rose-700"
          >
            {pending ? (
              <LoaderCircle aria-hidden="true" className="animate-spin" />
            ) : (
              <LogOut aria-hidden="true" />
            )}
            {t.common.logout}
          </Button>
        </div>
      </div>
    </div>
  );
}
