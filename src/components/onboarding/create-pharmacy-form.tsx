"use client";

import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CircleAlert, Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useLanguage } from "@/lib/i18n/language-context";
import {
  createPharmacySchema,
  type CreatePharmacyFormValues,
} from "@/lib/validation/onboarding";
import { createPharmacyAction } from "@/lib/server/auth-actions";

/**
 * Pharmacy onboarding form. Calls the server action, which creates the
 * organization + first (default) branch + Owner membership in one
 * database transaction via the create_pharmacy RPC. If the user already
 * belongs to a pharmacy, the action sends them to the dashboard instead
 * of creating a duplicate.
 */
export function CreatePharmacyForm({
  defaultValues,
}: {
  defaultValues: Partial<CreatePharmacyFormValues>;
}) {
  const { t } = useLanguage();
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<CreatePharmacyFormValues>({
    resolver: zodResolver(createPharmacySchema),
    defaultValues: {
      pharmacyName: defaultValues.pharmacyName ?? "",
      phone: defaultValues.phone ?? "",
      address: "",
      branchName: defaultValues.pharmacyName ?? "",
      branchAddress: "",
    },
  });

  const onSubmit = (values: CreatePharmacyFormValues) => {
    setError(null);
    startTransition(async () => {
      const formData = new FormData();
      for (const [key, value] of Object.entries(values)) {
        if (value !== undefined) formData.set(key, value);
      }
      const result = await createPharmacyAction(formData);
      if (!result.ok) setError(result.error);
      // On success the action redirects to /dashboard.
    });
  };

  const field = (
    id: keyof CreatePharmacyFormValues,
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
    <Card className="w-full max-w-lg">
      <CardHeader>
        <CardTitle>{t.onboarding.title}</CardTitle>
        <CardDescription>{t.onboarding.subtitle}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        <div
          role="note"
          className="flex gap-2.5 rounded-xl border border-brand-200 bg-brand-50 p-3 text-sm leading-relaxed text-brand-900 dark:text-brand-300"
        >
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p>{t.onboarding.note}</p>
        </div>

        {error ? (
          <div
            role="alert"
            className="flex gap-2.5 rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-sm leading-relaxed text-destructive"
          >
            <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <p>{error}</p>
          </div>
        ) : null}

        <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
          {field(
            "pharmacyName",
            t.onboarding.pharmacyName,
            <Input
              id="pharmacyName"
              autoComplete="organization"
              aria-invalid={Boolean(errors.pharmacyName)}
              {...register("pharmacyName")}
            />,
          )}
          {field(
            "phone",
            t.onboarding.phone,
            <Input
              id="phone"
              type="tel"
              autoComplete="tel"
              placeholder="01712345678"
              aria-invalid={Boolean(errors.phone)}
              {...register("phone")}
            />,
          )}
          {field(
            "address",
            t.onboarding.address,
            <Input
              id="address"
              autoComplete="street-address"
              aria-invalid={Boolean(errors.address)}
              {...register("address")}
            />,
          )}
          {field(
            "branchName",
            t.onboarding.branchName,
            <Input
              id="branchName"
              aria-invalid={Boolean(errors.branchName)}
              {...register("branchName")}
            />,
          )}
          {field(
            "branchAddress",
            t.onboarding.branchAddress,
            <Input
              id="branchAddress"
              autoComplete="street-address"
              aria-invalid={Boolean(errors.branchAddress)}
              {...register("branchAddress")}
            />,
          )}

          <Button type="submit" className="w-full" disabled={isPending}>
            {isPending ? "…" : t.onboarding.createButton}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
