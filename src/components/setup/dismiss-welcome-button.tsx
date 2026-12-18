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
      className="flex min-w-0 items-center gap-3.5 rounded-2xl border border-brand-100 bg-gradient-to-b from-background via-background to-brand-50/25 p-4 text-left shadow-[0_8px_30px_-12px_rgb(10_43_67/0.25),0_2px_8px_-2px_rgb(10_43_67/0.12)] transition-all hover:-translate-y-0.5 hover:border-brand-600 hover:shadow-lg active:translate-y-0 disabled:opacity-60"
    >
      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground">
        <Eye className="size-5" aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1 truncate text-[15px] font-medium">
        {isPending ? s.dismissing : s.lookAroundTitle}
      </span>
      <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
    </button>
  );
}
