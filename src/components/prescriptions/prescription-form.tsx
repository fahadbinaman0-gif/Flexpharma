"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Camera, CircleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { stickySaveBarClass } from "@/components/ui/sticky-save-bar";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/lib/i18n/language-context";
import {
  prescriptionSchema,
  type PrescriptionFormValues,
} from "@/lib/validation/prescriptions";
import { validatePrescriptionPhoto } from "@/lib/prescriptions";
import { createPrescriptionAction } from "@/lib/server/prescription-actions";

/**
 * Add-prescription form: photo + a few fields (owner design
 * 2026-12-11). Phone photos are downscaled in the browser before
 * upload (longest side 1600px, JPEG) so a counter upload on mobile
 * data stays fast; the server and the storage bucket re-check type
 * and size — browser validation is never trusted as security.
 */

const MAX_DIMENSION = 1600;
const DOWNSCALE_ABOVE_BYTES = 1_500_000;

async function downscalePhoto(file: File): Promise<File> {
  if (file.size <= DOWNSCALE_ABOVE_BYTES) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(
      1,
      MAX_DIMENSION / Math.max(bitmap.width, bitmap.height),
    );
    if (scale === 1 && file.type === "image/jpeg") return file;
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const context = canvas.getContext("2d");
    if (!context) return file;
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.85),
    );
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], "prescription.jpg", { type: "image/jpeg" });
  } catch {
    return file;
  }
}

export function PrescriptionForm() {
  const { t } = useLanguage();
  const p = t.prescriptions;
  const [error, setError] = useState<string | null>(null);
  const [photo, setPhoto] = useState<File | null>(null);
  const [isPending, startTransition] = useTransition();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<PrescriptionFormValues>({
    resolver: zodResolver(prescriptionSchema),
    defaultValues: {
      patientName: "",
      patientPhone: "",
      doctorName: "",
      note: "",
      refillDays: "",
    },
  });

  const previewUrl = useMemo(
    () => (photo ? URL.createObjectURL(photo) : null),
    [photo],
  );
  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const onPhotoChange = (file: File | undefined) => {
    setError(null);
    if (!file) return;
    const problem = validatePrescriptionPhoto(file);
    if (problem === "type") {
      setError(p.photoTypeError);
      return;
    }
    if (problem === "size") {
      setError(p.photoSizeError);
      return;
    }
    setPhoto(file);
  };

  const onSubmit = (values: PrescriptionFormValues) => {
    setError(null);
    if (!photo) {
      setError(p.photoRequired);
      return;
    }
    startTransition(async () => {
      const formData = new FormData();
      formData.set("patientName", values.patientName);
      formData.set("patientPhone", values.patientPhone);
      formData.set("doctorName", values.doctorName ?? "");
      formData.set("note", values.note ?? "");
      formData.set(
        "refillDays",
        values.refillDays === null || values.refillDays === undefined
          ? ""
          : String(values.refillDays),
      );
      formData.set("photo", await downscalePhoto(photo));
      const result = await createPrescriptionAction(formData);
      if (!result.ok) setError(result.error);
      // On success the action redirects to the prescription.
    });
  };

  const field = (
    id: keyof PrescriptionFormValues,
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

      <div className="flex min-w-0 flex-col gap-1.5">
        <Label htmlFor="photo">{p.photo}</Label>
        <input
          ref={fileInputRef}
          id="photo"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          capture="environment"
          className="sr-only"
          onChange={(event) => onPhotoChange(event.target.files?.[0])}
        />
        {previewUrl ? (
          <div className="flex flex-col items-start gap-2">
            {/* Local preview of the chosen file; not a stored photo. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={previewUrl}
              alt={p.photo}
              className="max-h-72 w-full rounded-xl border bg-muted/30 object-contain"
            />
            <Button
              type="button"
              variant="secondary"
              className="w-full sm:w-auto"
              onClick={() => fileInputRef.current?.click()}
            >
              <Camera className="size-4" aria-hidden="true" /> {p.photoChange}
            </Button>
          </div>
        ) : (
          <Button
            type="button"
            variant="secondary"
            className="h-24 w-full border-dashed [&_svg]:size-6"
            onClick={() => fileInputRef.current?.click()}
          >
            <Camera className="size-4" aria-hidden="true" /> {p.photoChoose}
          </Button>
        )}
        <p className="text-xs leading-relaxed text-muted-foreground">
          {p.photoHint}
        </p>
      </div>

      {field(
        "patientName",
        p.patientName,
        <Input
          id="patientName"
          className="min-w-0"
          aria-invalid={Boolean(errors.patientName)}
          {...register("patientName")}
        />,
      )}
      <div className="grid gap-3.5 sm:grid-cols-2">
      {field(
        "patientPhone",
        p.patientPhone,
        <Input
          id="patientPhone"
          type="tel"
          inputMode="tel"
          placeholder="01712345678"
          className="min-w-0"
          aria-invalid={Boolean(errors.patientPhone)}
          {...register("patientPhone")}
        />,
      )}
      {field(
        "doctorName",
        p.doctorName,
        <Input
          id="doctorName"
          className="min-w-0"
          {...register("doctorName")}
        />,
      )}
      </div>
      <div className="grid gap-3.5 sm:grid-cols-2">
      {field(
        "refillDays",
        p.refillDays,
        <Input
          id="refillDays"
          type="number"
          inputMode="numeric"
          min={1}
          max={365}
          placeholder="30"
          className="min-w-0"
          aria-invalid={Boolean(errors.refillDays)}
          {...register("refillDays")}
        />,
        p.refillDaysHint,
      )}
      {field(
        "note",
        p.note,
        <Input id="note" className="min-w-0" {...register("note")} />,
      )}

      </div>
      <div className={cn(stickySaveBarClass, "flex")}>
        <Button type="submit" className="h-11 w-full sm:ml-auto sm:w-auto sm:px-6" disabled={isPending}>
          {isPending ? "…" : p.savePrescription}
        </Button>
      </div>
    </form>
  );
}
