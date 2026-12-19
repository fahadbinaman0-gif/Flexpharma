"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ChevronRight, Eye } from "lucide-react";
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
      className="flex min-w-0 items-center gap-3.5 rounded-2xl border border-dashed bg-muted/40 p-4 text-left text-muted-foreground outline-none transition-colors hover:border-brand-300 hover:text-foreground focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2 disabled:opacity-60 sm:col-span-2"
    >
      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-background text-muted-foreground">
        <Eye className="size-5" aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1 text-[15px] font-medium leading-snug">
        {isPending ? s.dismissing : s.lookAroundTitle}
      </span>
      <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
    </button>
  );
}
