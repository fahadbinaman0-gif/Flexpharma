"use client";

import { useState, useTransition } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CircleUserRound, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import {
  SettingsField,
  SettingsReadOnlyRow,
  SettingsSaveBar,
  SettingsSectionCard,
} from "@/components/settings/settings-section";
import { DateOfBirthField } from "@/components/settings/date-of-birth-field";
import { useLanguage } from "@/lib/i18n/language-context";
import {
  accountProfileSchema,
  type AccountProfileFormValues,
  type AccountProfileValues,
} from "@/lib/validation/settings";
import { updateMyAccountAction } from "@/lib/server/settings-actions";
import { PremiumSelect } from "@/components/ui/premium-select";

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
  const initials = (defaultValues.fullName || email || "?")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("") || "?";
  return (
    <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
      <section className="relative min-w-0 overflow-hidden rounded-[1.75rem] bg-gradient-to-br from-[#0a2b43] via-[#0d3d56] to-teal-600 p-5 text-white shadow-[0_20px_44px_-18px_rgb(10_43_67/0.65)]">
        <span aria-hidden="true" className="pointer-events-none absolute -right-8 -top-10 size-36 rounded-full bg-white/10 blur-2xl" />
        <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-px bg-white/40" />
        <div className="relative flex min-w-0 items-center gap-4">
          <span aria-hidden="true" className="flex size-16 shrink-0 items-center justify-center rounded-2xl bg-white/15 text-xl font-bold tracking-wide ring-1 ring-inset ring-white/30 backdrop-blur">
            {initials}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-lg font-bold tracking-tight">{defaultValues.fullName || email}</p>
            <p className="mt-0.5 truncate text-sm text-white/75">{email}</p>
            <span className="mt-2.5 inline-flex max-w-full items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-bold capitalize text-[#0a2b43]">
              <ShieldCheck className="size-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">{role}</span>
            </span>
          </div>
        </div>
      </section>
      <SettingsSectionCard
        icon={CircleUserRound}
        title={settings.personalSection}
        className="overflow-hidden rounded-[1.5rem] border-slate-200/80 bg-gradient-to-b from-white to-slate-50/70 shadow-[0_16px_36px_-20px_rgb(10_43_67/0.35)] dark:border-white/10 dark:from-slate-900 dark:to-slate-950"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <SettingsField
            label={settings.fullName}
            htmlFor="fullName"
            error={errors.fullName?.message}
          >
            <Input id="fullName" className="h-11 rounded-xl bg-white shadow-sm dark:bg-white/5" {...register("fullName")} />
          </SettingsField>
          <SettingsField
            label={settings.phone}
            htmlFor="phone"
            error={errors.phone?.message}
          >
            <Input
              id="phone"
              type="tel"
              inputMode="tel"
              placeholder="01712345678"
              className="h-11 rounded-xl bg-white shadow-sm dark:bg-white/5"
              {...register("phone")}
            />
          </SettingsField>
          <SettingsField
            label={settings.dateOfBirth}
            htmlFor="dateOfBirth"
            error={errors.dateOfBirth?.message}
          >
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
          </SettingsField>
          <SettingsField
            label={settings.gender}
            htmlFor="gender"
            error={errors.gender?.message}
          >
            <PremiumSelect
              id="gender"
              aria-invalid={Boolean(errors.gender)}
              className="flex h-11 w-full min-w-0 rounded-xl border border-input bg-white px-3 py-2 text-sm shadow-sm dark:bg-white/5"
              {...register("gender")}
            >
              <option value="">—</option>
              <option value="male">{settings.male}</option>
              <option value="female">{settings.female}</option>
            </PremiumSelect>
          </SettingsField>
        </div>
        <SettingsField
          label={settings.address}
          htmlFor="address"
          error={errors.address?.message}
          className="mt-4"
        >
          <Input id="address" className="h-11 rounded-xl bg-white shadow-sm dark:bg-white/5" {...register("address")} />
        </SettingsField>
      </SettingsSectionCard>

      <SettingsSectionCard icon={ShieldCheck} title={settings.accountSection} className="overflow-hidden rounded-[1.5rem] border-slate-200/80 bg-gradient-to-b from-white to-slate-50/70 shadow-[0_16px_36px_-20px_rgb(10_43_67/0.35)] dark:border-white/10 dark:from-slate-900 dark:to-slate-950">
        <div className="divide-y">
          <SettingsReadOnlyRow label={settings.email} value={email} />
          <SettingsReadOnlyRow label={settings.role} value={role} badge />
        </div>
      </SettingsSectionCard>

      <SettingsSaveBar
        pending={isPending}
        saveLabel={t.common.save}
        savingLabel={t.common.saving}
        error={error}
        savedLabel={saved ? t.common.saved : null}
      />
    </form>
  );
}
