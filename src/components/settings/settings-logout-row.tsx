"use client";

import { useState, useTransition } from "react";
import { LogOut } from "lucide-react";
import { LogoutConfirmDialog } from "@/components/layout/logout-confirm-dialog";
import { Card, CardContent } from "@/components/ui/card";
import { useLanguage } from "@/lib/i18n/language-context";

/**
 * Settings hub Log out row (owner, 2026-12-19): tapping it opens
 * the confirm dialog first instead of signing out at once — only
 * the dialog's red Log out button runs the sign-out action.
 */
export function SettingsLogoutRow({
  signOutAction,
}: {
  signOutAction: () => Promise<void>;
}) {
  const { t } = useLanguage();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [isPending, startTransition] = useTransition();

  return (
    <div className="mt-6">
      <button
        type="button"
        disabled={isPending}
        onClick={() => setConfirmOpen(true)}
        className="group w-full rounded-[1.4rem] text-left outline-none focus-visible:ring-2 focus-visible:ring-red-500 focus-visible:ring-offset-2 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-70"
      >
        <Card className="relative overflow-hidden rounded-[1.25rem] border-slate-200/70 bg-[linear-gradient(160deg,#ffffff_0%,#ffffff_55%,#fdf4f4_100%)] shadow-[0_10px_28px_-14px_rgb(10_43_67/0.28),0_2px_6px_-2px_rgb(10_43_67/0.10),inset_0_1px_0_#ffffff] transition-all hover:-translate-y-0.5 hover:border-red-300 hover:shadow-[0_18px_40px_-16px_rgb(127_29_29/0.35)] active:translate-y-0 dark:border-white/10 dark:from-slate-900 dark:via-slate-900 dark:to-red-950/40">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -right-10 -top-14 size-32 rounded-full bg-red-100/50 blur-2xl dark:bg-red-500/10"
          />
          <CardContent className="relative flex items-center gap-3.5 p-4">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-[0.9rem] bg-gradient-to-br from-[#e05252] to-[#c23333] text-white shadow-lg shadow-red-700/25 ring-1 ring-inset ring-red-200/60 [box-shadow:inset_0_1px_0_rgb(255_255_255/0.35),0_8px_16px_-8px_rgb(127_29_29/0.55)]">
              <LogOut className="size-5" aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1 truncate text-[15px] font-[650] tracking-[-0.015em] text-red-700 dark:text-red-300">
              {t.common.logout}
            </span>
          </CardContent>
        </Card>
      </button>
      <LogoutConfirmDialog
        open={confirmOpen}
        pending={isPending}
        onClose={() => setConfirmOpen(false)}
        onConfirm={() => startTransition(() => signOutAction())}
      />
    </div>
  );
}
