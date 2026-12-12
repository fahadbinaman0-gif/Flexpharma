"use client";

import { useState, useTransition } from "react";
import { CircleAlert, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/lib/i18n/language-context";
import { deletePrescriptionAction } from "@/lib/server/prescription-actions";

/**
 * Delete a prescription + its photo, with an inline confirm step
 * (no nested form — the confirm is plain buttons). Owner/Manager
 * only; the server action and RLS enforce that, this component is
 * only rendered for those roles.
 */
export function DeletePrescriptionButton({
  prescriptionId,
}: {
  prescriptionId: string;
}) {
  const { t } = useLanguage();
  const p = t.prescriptions;
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  if (!confirming) {
    return (
      <Button
        type="button"
        variant="secondary"
        className="text-destructive"
        onClick={() => setConfirming(true)}
      >
        <Trash2 className="size-4" aria-hidden="true" /> {p.deletePrescription}
      </Button>
    );
  }

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-destructive/30 bg-destructive/10 p-3">
      <p className="text-sm leading-relaxed text-destructive">
        {p.deleteConfirm}
      </p>
      {error ? (
        <p role="alert" className="flex gap-2 text-sm text-destructive">
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {error}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="destructive"
          disabled={isPending}
          onClick={() => {
            setError(null);
            startTransition(async () => {
              const result = await deletePrescriptionAction(prescriptionId);
              if (!result.ok) setError(result.error);
              // On success the action redirects to the list.
            });
          }}
        >
          {isPending ? "…" : p.deleteConfirmButton}
        </Button>
        <Button
          type="button"
          variant="secondary"
          disabled={isPending}
          onClick={() => setConfirming(false)}
        >
          {t.common.cancel}
        </Button>
      </div>
    </div>
  );
}
