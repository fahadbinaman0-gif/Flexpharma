"use client";

import { useState, useTransition } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CircleAlert } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { OpeningHoursField } from "@/components/settings/opening-hours-field";
import { useLanguage } from "@/lib/i18n/language-context";
import {
  pharmacyProfileSchema,
  type PharmacyProfileFormValues,
} from "@/lib/validation/settings";
import { updatePharmacyProfileAction } from "@/lib/server/settings-actions";

/**
 * Pharmacy profile form (Settings) — the Owner edits the pharmacy's
 * name, phone, address, drug license, proprietor, email and opening
 * hours. Stays on the page after saving.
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
    control,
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
      else {
        setSaved(true);
        toast.success(t.common.saved);
      }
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
      {field(
        "drugLicense",
        t.pages.settings.drugLicense,
        <Input id="drugLicense" {...register("drugLicense")} />,
      )}
      {field(
        "proprietor",
        t.pages.settings.proprietor,
        <Input id="proprietor" {...register("proprietor")} />,
      )}
      {field(
        "email",
        t.pages.settings.email,
        <Input id="email" inputMode="email" {...register("email")} />,
      )}
      <Controller
        name="openingHours"
        control={control}
        render={({ field }) => (
          <div className="flex flex-col gap-2">
            <Label htmlFor="openingHours">
              {t.pages.settings.openingHours}
            </Label>
            <OpeningHoursField
              id="openingHours"
              value={field.value ?? ""}
              onChange={field.onChange}
              ariaInvalid={!!errors.openingHours}
            />
            {errors.openingHours ? (
              <p role="alert" className="text-xs text-destructive">
                {errors.openingHours.message}
              </p>
            ) : null}
          </div>
        )}
      />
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
