"use client";

import { useTransition } from "react";
import { LogOut } from "lucide-react";
import { signOutAction } from "@/lib/server/auth-actions";
import { useLanguage } from "@/lib/i18n/language-context";

/** Signed-in user menu action: calls the server sign-out action. */
export function LogoutButton({ email }: { email: string }) {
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
      <span className="hidden max-w-40 truncate sm:inline">{email}</span>
      <LogOut className="size-4" aria-hidden="true" />
      <span className="hidden md:inline">{t.common.logout}</span>
    </button>
  );
}
