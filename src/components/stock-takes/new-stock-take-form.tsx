"use client";

import { useState, useTransition } from "react";
import { CircleAlert, ClipboardList } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useLanguage } from "@/lib/i18n/language-context";
import { createStockTakeAction } from "@/lib/server/stock-take-actions";

/** Start a stock-take session: optional name + note, then count. */
export function NewStockTakeForm() {
  const { t } = useLanguage();
  const s = t.stockTake;
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        const formData = new FormData(event.currentTarget);
        setError(null);
        startTransition(async () => {
          const result = await createStockTakeAction(formData);
          if (!result.ok) setError(result.error);
          // On success the action redirects into the counting screen.
        });
      }}
    >
      <div className="flex flex-col gap-2">
        <Label htmlFor="stock-take-name">{s.nameLabel}</Label>
        <Input
          id="stock-take-name"
          name="name"
          placeholder={s.namePlaceholder}
          maxLength={120}
          className="h-12 min-w-0 text-base"
          autoComplete="off"
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="stock-take-note">{s.noteLabel}</Label>
        <Input
          id="stock-take-note"
          name="note"
          maxLength={1000}
          className="h-12 min-w-0 text-base"
          autoComplete="off"
        />
      </div>
      {error ? (
        <p
          role="alert"
          className="flex gap-2 text-sm text-destructive"
        >
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {error}
        </p>
      ) : null}
      <Button type="submit" className="h-12" disabled={isPending}>
        <ClipboardList className="size-4" aria-hidden="true" />
        {isPending ? "…" : s.startCounting}
      </Button>
    </form>
  );
}
