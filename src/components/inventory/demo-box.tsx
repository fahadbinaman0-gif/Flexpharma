"use client";

import { useState, useTransition } from "react";
import { CircleAlert, Database } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/lib/i18n/language-context";
import type { ActionResult } from "@/lib/server/auth-actions";
import {
  removeDemoDataAction,
  seedDemoDataAction,
} from "@/lib/server/inventory-actions";

/**
 * Demo data box (Phase 13) — Owner / Manager only.
 *
 * Previously this was two plain <form action={voidWrapper}> forms, and
 * the void wrappers swallowed the action's result — when removing the
 * demo data failed (e.g. a sale or purchase mixes demo and real
 * medicines, so the demo-only cleanup correctly refuses), the user saw
 * nothing at all. This client component calls the real actions and
 * shows their error message, using the same alert style as the other
 * forms. On success the action redirects to /inventory.
 */
export function DemoBox({ demoCount }: { demoCount: number }) {
  const { t } = useLanguage();
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const run = (action: () => Promise<ActionResult>) => {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (!result.ok) setError(result.error ?? "Something went wrong.");
      // On success the action redirects.
    });
  };

  return (
    <div className="mt-6 rounded-2xl border bg-card p-4 shadow-sm">
      <div className="flex items-center gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700 dark:bg-brand-950/60 dark:text-brand-300">
          <Database className="size-5" aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1 text-[15px] font-semibold">
          {t.pages.settings.demoData}
        </span>
        {demoCount > 0 ? (
          <span className="shrink-0 rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-semibold tabular-nums text-brand-700 dark:bg-brand-950/60 dark:text-brand-300">
            {demoCount}
          </span>
        ) : null}
      </div>
      <p className="mt-3 text-sm text-muted-foreground">{t.inventory.demoNote}</p>
      {error ? (
        <div
          role="alert"
          className="mt-3 flex gap-2.5 rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-sm leading-relaxed text-destructive"
        >
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p>{error}</p>
        </div>
      ) : null}
      <div className="mt-3 flex flex-wrap gap-2">
        {demoCount === 0 ? (
          <Button
            type="button"
            variant="secondary"
            disabled={isPending}
            onClick={() => run(seedDemoDataAction)}
          >
            {t.inventory.loadDemo}
          </Button>
        ) : (
          <Button
            type="button"
            variant="secondary"
            disabled={isPending}
            onClick={() => run(removeDemoDataAction)}
          >
            {t.inventory.removeDemoCount.replace("{n}", String(demoCount))}
          </Button>
        )}
      </div>
    </div>
  );
}
