"use client";

import { useState, useTransition } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CircleAlert } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DateOfBirthField } from "@/components/settings/date-of-birth-field";
import { useLanguage } from "@/lib/i18n/language-context";
import {
  accountProfileSchema,
  type AccountProfileFormValues,
  type AccountProfileValues,
} from "@/lib/validation/settings";
import { updateMyAccountAction } from "@/lib/server/settings-actions";

/**
 * My account form (Settings) — the signed-in user edits their own
 * personal details: display name, phone, date of birth (Day /
 * Month / Year), gender and address. Only the name is required.
 * Email and role are shown read-only: email is the login
 * identity and role is set by the Owner. The profile photo moved
 * to the Pharmacy Profile page as the pharmacy logo (user,
 * 2026-12-09) — it no longer lives here.
 */
export function AccountForm({
  defaultValues,
  email,
  role,
}: {
  defaultValues: AccountProfileFormValues;
  email: string;
  role: string;
}) {
  const { t } = useLanguage();
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [isPending, startTransition] = useTransition();

  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<AccountProfileFormValues, unknown, AccountProfileValues>({
    resolver: zodResolver(accountProfileSchema),
    defaultValues,
  });

  const onSubmit = (values: AccountProfileValues) => {
    setError(null);
    setSaved(false);
    startTransition(async () => {
      const formData = new FormData();
      for (const [key, value] of Object.entries(values)) {
        formData.set(key, value ?? "");
      }
      const result = await updateMyAccountAction(formData);
      if (!result.ok) setError(result.error);
      else {
        setSaved(true);
        toast.success(t.common.saved);
      }
    });
  };

  const settings = t.pages.settings;
  return (
    <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <Label htmlFor="fullName">{settings.fullName}</Label>
        <Input id="fullName" {...register("fullName")} />
        {errors.fullName ? (
          <p role="alert" className="text-xs text-destructive">
            {errors.fullName?.message}
          </p>
        ) : null}
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="phone">{settings.phone}</Label>
        <Input
          id="phone"
          type="tel"
          inputMode="tel"
          placeholder="01712345678"
          {...register("phone")}
        />
        {errors.phone ? (
          <p role="alert" className="text-xs text-destructive">
            {errors.phone?.message}
          </p>
        ) : null}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Label htmlFor="dateOfBirth">{settings.dateOfBirth}</Label>
          <Controller
            name="dateOfBirth"
            control={control}
            render={({ field: { value, onChange } }) => (
              <DateOfBirthField
                id="dateOfBirth"
                value={value ?? ""}
                onChange={onChange}
                ariaInvalid={Boolean(errors.dateOfBirth)}
              />
            )}
          />
          {errors.dateOfBirth ? (
            <p role="alert" className="text-xs text-destructive">
              {errors.dateOfBirth?.message}
            </p>
          ) : null}
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="gender">{settings.gender}</Label>
          <select
            id="gender"
            aria-invalid={Boolean(errors.gender)}
            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            {...register("gender")}
          >
            <option value="">—</option>
            <option value="male">{settings.male}</option>
            <option value="female">{settings.female}</option>
          </select>
          {errors.gender ? (
            <p role="alert" className="text-xs text-destructive">
              {errors.gender?.message}
            </p>
          ) : null}
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="address">{settings.address}</Label>
        <Input id="address" {...register("address")} />
        {errors.address ? (
          <p role="alert" className="text-xs text-destructive">
            {errors.address?.message}
          </p>
        ) : null}
      </div>
      <div className="flex flex-col gap-2">
        <Label>{settings.email}</Label>
        <p className="text-sm">{email}</p>
      </div>
      <div className="flex flex-col gap-2">
        <Label>{settings.role}</Label>
        <p className="text-sm capitalize">{role}</p>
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
