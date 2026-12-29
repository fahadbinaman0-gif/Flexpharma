"use client";

import { useState, useTransition, type FormEvent } from "react";
import { CircleAlert } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/lib/i18n/language-context";
import { TOGGLEABLE_MODULES, MODULE_LABEL_KEYS } from "@/lib/modules";
import { saveModuleAccessAction } from "@/lib/server/module-access-actions";
import type { Permission } from "@/lib/server/permissions";

/**
 * Module access form (Staff page, Owner only) — one checkbox per
 * role (Manager / Staff) and module. An unchecked box sends nothing,
 * and the action treats a missing key as OFF, so the saved state is
 * always complete. Stays on the page after saving.
 */
export function ModuleAccessForm({
  initial,
}: {
  initial: Record<"manager" | "staff", Record<Permission, boolean>>;
}) {
  const { t } = useLanguage();
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [isPending, startTransition] = useTransition();

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setSaved(false);
    const formData = new FormData(event.currentTarget);
    startTransition(async () => {
      const result = await saveModuleAccessAction(formData);
      if (!result.ok) setError(result.error);
      else {
        setSaved(true);
        toast.success(t.common.saved);
      }
    });
  };

  const roles: { role: "manager" | "staff"; heading: string }[] = [
    { role: "manager", heading: t.moduleAccess.managerRole },
    { role: "staff", heading: t.moduleAccess.staffRole },
  ];

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      <div className="grid items-start gap-4 lg:grid-cols-2">
        {roles.map(({ role, heading }) => (
          <div key={role} className="min-w-0 rounded-[1.25rem] border border-slate-200/80 bg-white/80 p-4 shadow-sm dark:border-white/10 dark:bg-white/5">
            <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold">
              <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-semibold text-brand-700 dark:bg-brand-950/60 dark:text-brand-300">
                {heading}
              </span>
            </h3>
            <div className="divide-y">
              {TOGGLEABLE_MODULES.map((module) => {
                const info = t.moduleAccess.modules[MODULE_LABEL_KEYS[module]];
                return (
                  <label
                    key={module}
                    htmlFor={`${role}.${module}`}
                    className="flex cursor-pointer items-center gap-3 py-2.5 first:pt-1 last:pb-0"
                  >
                    <span className="min-w-0 flex-1 text-[15px] font-medium">
                      {info.label}
                    </span>
                    <input
                      type="checkbox"
                      id={`${role}.${module}`}
                      name={`${role}.${module}`}
                      defaultChecked={initial[role][module]}
                      className="peer sr-only"
                    />
                    <span
                      aria-hidden="true"
                      className="relative h-6 w-11 shrink-0 rounded-full bg-muted transition-colors after:absolute after:left-0.5 after:top-0.5 after:size-5 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:bg-gradient-to-r peer-checked:from-[#3b2d8f] peer-checked:to-teal-600 peer-checked:after:translate-x-5 peer-focus-visible:ring-2 peer-focus-visible:ring-brand-600 peer-focus-visible:ring-offset-2"
                    />
                  </label>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      {/* Sticky save bar: save after toggling any module, without
          scrolling past both role cards to the very bottom. The
          error/saved result shows here too, wherever Save was tapped. */}
      <div className="sticky bottom-3 z-20 flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-background/95 p-3 shadow-lg backdrop-blur supports-[backdrop-filter]:bg-background/85 [margin-bottom:env(safe-area-inset-bottom)]">
        <div className="min-w-0 flex-1" aria-live="polite">
          {error ? (
            <p role="alert" className="flex items-center gap-2 text-sm text-destructive">
              <CircleAlert className="size-4 shrink-0" aria-hidden="true" />
              <span className="min-w-0">{error}</span>
            </p>
          ) : saved ? (
            <p role="status" className="text-sm font-medium text-brand-700">
              {t.common.saved}
            </p>
          ) : (
            <p className="truncate text-sm font-medium">{t.moduleAccess.title}</p>
          )}
        </div>
        <Button type="submit" disabled={isPending} className="shrink-0">
          {isPending ? t.common.saving : t.common.save}
        </Button>
      </div>
    </form>
  );
}
