"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Eye } from "lucide-react";
import { useLanguage } from "@/lib/i18n/language-context";
import { dismissWelcomeSetupAction } from "@/lib/server/shelf-setup-actions";

/**
 * "I'll look around first" — the fourth welcome choice. Persists
 * the dismissal server-side (migration 0047) so the dashboard
 * banner does not nag, then goes to the dashboard either way:
 * before 0047 is applied the dismissal cannot persist yet, but
 * the shopkeeper's choice to look around is still honoured for
 * this visit.
 */
export function DismissWelcomeButton() {
  const { t } = useLanguage();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [done, setDone] = useState(false);
  const s = t.welcomeSetup;

  const onClick = () => {
    startTransition(async () => {
      await dismissWelcomeSetupAction();
      setDone(true);
      router.push("/dashboard");
      router.refresh();
    });
  };

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={isPending || done}
      className="flex min-w-0 items-start gap-3 rounded-2xl border bg-card p-4 text-left shadow-sm transition hover:border-brand-300 disabled:opacity-60 dark:hover:border-brand-800"
    >
      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground">
        <Eye className="size-5" aria-hidden="true" />
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-semibold">
          {isPending ? s.dismissing : s.lookAroundTitle}
        </span>
        <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">
          {s.lookAroundHint}
        </span>
      </span>
    </button>
  );
}
