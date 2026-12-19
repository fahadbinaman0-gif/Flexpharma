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
        className="group w-full text-left disabled:cursor-not-allowed disabled:opacity-70"
      >
        <Card className="transition-all hover:-translate-y-0.5 hover:border-red-600 hover:shadow-lg active:translate-y-0">
          <CardContent className="flex items-center gap-3.5 p-4">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-red-50 to-red-100/70 text-red-700 ring-1 ring-inset ring-red-100 dark:from-red-950/60 dark:to-red-900/40 dark:text-red-300 dark:ring-red-900">
              <LogOut className="size-5" aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1 truncate text-[15px] font-semibold">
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
