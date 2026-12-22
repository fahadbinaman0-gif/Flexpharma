"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CalendarCheck, CircleAlert, RotateCcw, UserX, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/lib/i18n/language-context";
import type { AppointmentStatus } from "@/lib/appointments";
import { setAppointmentStatusAction } from "@/lib/server/appointment-actions";

/**
 * Status buttons for one appointment (list card + detail page).
 * Mark done and Reopen act at once; Cancel and Did-not-come ask
 * first with an inline confirm (plain buttons — never a form
 * inside a form). The server re-checks the transition.
 */
export function AppointmentStatusActions({
  appointmentId,
  status,
}: {
  appointmentId: string;
  status: AppointmentStatus;
}) {
  const { t } = useLanguage();
  const a = t.appointments;
  const router = useRouter();
  const [confirming, setConfirming] = useState<"cancelled" | "no_show" | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const apply = (next: AppointmentStatus) => {
    setError(null);
    startTransition(async () => {
      const result = await setAppointmentStatusAction(appointmentId, next);
      if (!result.ok) {
        setError(result.error);
        setConfirming(null);
      } else {
        setConfirming(null);
        router.refresh();
      }
    });
  };

  if (confirming) {
    const isCancel = confirming === "cancelled";
    return (
      <div className="flex flex-col gap-3 rounded-xl border border-destructive/30 bg-destructive/10 p-3">
        <p className="text-sm leading-relaxed text-destructive">
          {isCancel ? a.cancelConfirm : a.noShowConfirm}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="destructive"
            size="sm"
            disabled={isPending}
            onClick={() => apply(confirming)}
          >
            {isPending
              ? "…"
              : isCancel
                ? a.cancelConfirmButton
                : a.noShowConfirmButton}
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={isPending}
            onClick={() => setConfirming(null)}
          >
            {t.common.cancel}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      {error ? (
        <p role="alert" className="flex gap-2 text-sm text-destructive">
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {error}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2 [&>button]:min-w-0 [&>button]:flex-1 [&>button]:whitespace-normal sm:[&>button]:flex-none">
        {status === "scheduled" ? (
          <>
            <Button
              type="button"
              size="sm"
              disabled={isPending}
              onClick={() => apply("done")}
            >
              <CalendarCheck className="size-4" aria-hidden="true" />
              {a.markDone}
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={isPending}
              onClick={() => setConfirming("no_show")}
            >
              <UserX className="size-4" aria-hidden="true" />
              {a.markNoShow}
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="text-destructive"
              disabled={isPending}
              onClick={() => setConfirming("cancelled")}
            >
              <XCircle className="size-4" aria-hidden="true" />
              {a.cancelAppointment}
            </Button>
          </>
        ) : (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={isPending}
            onClick={() => apply("scheduled")}
          >
            <RotateCcw className="size-4" aria-hidden="true" />
            {a.reopen}
          </Button>
        )}
      </div>
    </div>
  );
}
