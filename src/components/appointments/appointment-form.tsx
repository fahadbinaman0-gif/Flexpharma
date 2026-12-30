"use client";

import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CircleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { stickySaveBarClass } from "@/components/ui/sticky-save-bar";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/lib/i18n/language-context";
import {
  appointmentSchema,
  type AppointmentFormValues,
} from "@/lib/validation/appointments";
import {
  createAppointmentAction,
  updateAppointmentAction,
} from "@/lib/server/appointment-actions";

/**
 * Add / edit appointment form. The datetime-local value is a Dhaka
 * wall-clock string — the server converts it to a UTC instant, so
 * the booked time is the picked time whatever timezone the phone
 * is set to. Phone is optional but encouraged (WhatsApp reminder).
 */
export function AppointmentForm({
  appointmentId,
  defaultValues,
}: {
  /** Present when editing an existing appointment. */
  appointmentId?: string;
  defaultValues?: AppointmentFormValues;
}) {
  const { t } = useLanguage();
  const a = t.appointments;
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<AppointmentFormValues>({
    resolver: zodResolver(appointmentSchema),
    defaultValues: defaultValues ?? {
      patientName: "",
      patientPhone: "",
      doctorName: "",
      note: "",
      appointmentAt: "",
    },
  });

  const onSubmit = (values: AppointmentFormValues) => {
    setError(null);
    startTransition(async () => {
      const formData = new FormData();
      formData.set("patientName", values.patientName);
      formData.set("patientPhone", values.patientPhone ?? "");
      formData.set("doctorName", values.doctorName ?? "");
      formData.set("note", values.note ?? "");
      formData.set("appointmentAt", values.appointmentAt);
      const result = appointmentId
        ? await updateAppointmentAction(appointmentId, formData)
        : await createAppointmentAction(formData);
      if (!result.ok) setError(result.error);
      // On success the action redirects to the appointment.
    });
  };

  const field = (
    id: keyof AppointmentFormValues,
    label: string,
    input: React.ReactNode,
    hint?: string,
  ) => (
    <div className="flex min-w-0 flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {input}
      {hint ? (
        <p className="text-xs leading-relaxed text-muted-foreground">{hint}</p>
      ) : null}
      {errors[id] ? (
        <p role="alert" className="text-xs text-destructive">
          {errors[id]?.message}
        </p>
      ) : null}
    </div>
  );

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      className="flex flex-col gap-3.5"
      noValidate
    >
      {error ? (
        <div
          role="alert"
          className="flex gap-2.5 rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-sm leading-relaxed text-destructive"
        >
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p>{error}</p>
        </div>
      ) : null}

      {field(
        "patientName",
        a.patientName,
        <Input
          id="patientName"
          className="min-w-0"
          aria-invalid={Boolean(errors.patientName)}
          {...register("patientName")}
        />,
      )}
      <div className="grid gap-3.5 sm:grid-cols-2">
      {field(
        "appointmentAt",
        a.appointmentAt,
        <Input
          id="appointmentAt"
          type="datetime-local"
          className="min-w-0"
          aria-invalid={Boolean(errors.appointmentAt)}
          {...register("appointmentAt")}
        />,
        a.appointmentAtHint,
      )}
      {field(
        "patientPhone",
        a.patientPhone,
        <Input
          id="patientPhone"
          type="tel"
          inputMode="tel"
          placeholder="01712345678"
          className="min-w-0"
          aria-invalid={Boolean(errors.patientPhone)}
          {...register("patientPhone")}
        />,
        a.patientPhoneHint,
      )}
      </div>
      <div className="grid gap-3.5 sm:grid-cols-2">
      {field(
        "doctorName",
        a.doctorName,
        <Input
          id="doctorName"
          className="min-w-0"
          {...register("doctorName")}
        />,
      )}
      {field(
        "note",
        a.note,
        <Input id="note" className="min-w-0" {...register("note")} />,
      )}

      </div>
      <div className={appointmentId ? "flex" : cn(stickySaveBarClass, "flex")}>
        <Button type="submit" className="h-11 w-full sm:ml-auto sm:w-auto sm:px-6" disabled={isPending}>
          {isPending ? "…" : appointmentId ? a.saveChanges : a.saveAppointment}
        </Button>
      </div>
    </form>
  );
}
