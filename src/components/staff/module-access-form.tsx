"use client";

import { useState, useTransition, type FormEvent } from "react";
import { CircleAlert } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
      <div className="grid gap-4 lg:grid-cols-2">
        {roles.map(({ role, heading }) => (
          <Card key={role}>
            <CardContent className="pt-6">
              <h3 className="mb-4 text-sm font-semibold">{heading}</h3>
              <div className="flex flex-col gap-3">
                {TOGGLEABLE_MODULES.map((module) => {
                  const info =
                    t.moduleAccess.modules[MODULE_LABEL_KEYS[module]];
                  return (
                    <div key={module} className="flex items-start gap-3">
                      <Input
                        type="checkbox"
                        id={`${role}.${module}`}
                        name={`${role}.${module}`}
                        defaultChecked={initial[role][module]}
                        className="mt-0.5 size-4 shrink-0"
                      />
                      <div>
                        <Label htmlFor={`${role}.${module}`}>{info.label}</Label>
                        <p className="text-xs leading-relaxed text-muted-foreground">
                          {info.description}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
      {error ? (
        <p role="alert" className="flex items-center gap-2 text-sm text-destructive">
          <CircleAlert className="size-4" aria-hidden="true" /> {error}
        </p>
      ) : null}
      {saved ? (
        <p role="status" className="text-sm text-brand-700">
          {t.common.saved}
        </p>
      ) : null}
      <div>
        <Button type="submit" disabled={isPending}>
          {isPending ? t.common.saving : t.common.save}
        </Button>
      </div>
    </form>
  );
}
