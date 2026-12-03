"use client";

import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CircleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useLanguage } from "@/lib/i18n/language-context";
import {
  pharmacyProfileSchema,
  type PharmacyProfileFormValues,
} from "@/lib/validation/settings";
import { updatePharmacyProfileAction } from "@/lib/server/settings-actions";

/**
 * Pharmacy profile form (Settings) — the Owner edits the pharmacy's
 * name, phone and address. Stays on the page after saving.
 */
export function PharmacyProfileForm({
  defaultValues,
}: {
  defaultValues: PharmacyProfileFormValues;
}) {
  const { t } = useLanguage();
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [isPending, startTransition] = useTransition();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<PharmacyProfileFormValues>({
    resolver: zodResolver(pharmacyProfileSchema),
    defaultValues,
  });

  const onSubmit = (values: PharmacyProfileFormValues) => {
    setError(null);
    setSaved(false);
    startTransition(async () => {
      const formData = new FormData();
      for (const [key, value] of Object.entries(values)) {
        formData.set(key, value ?? "");
      }
      const result = await updatePharmacyProfileAction(formData);
      if (!result.ok) setError(result.error);
      else setSaved(true);
    });
  };

  const field = (
    id: keyof PharmacyProfileFormValues,
    label: string,
    input: React.ReactNode,
  ) => (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>
      {input}
      {errors[id] ? (
        <p role="alert" className="text-xs text-destructive">
          {errors[id]?.message}
        </p>
      ) : null}
    </div>
  );

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
      {field(
        "pharmacyName",
        t.pages.settings.pharmacyName,
        <Input id="pharmacyName" {...register("pharmacyName")} />,
      )}
      {field(
        "phone",
        t.pages.settings.phone,
        <Input id="phone" inputMode="tel" {...register("phone")} />,
      )}
      {field(
        "address",
        t.pages.settings.address,
        <Input id="address" {...register("address")} />,
      )}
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
