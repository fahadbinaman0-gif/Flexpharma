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
      <SettingsSectionCard
        icon={CircleUserRound}
        title={settings.personalSection}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <SettingsField
            label={settings.fullName}
            htmlFor="fullName"
            error={errors.fullName?.message}
          >
            <Input id="fullName" {...register("fullName")} />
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
            <select
              id="gender"
              aria-invalid={Boolean(errors.gender)}
              className="flex h-10 w-full min-w-0 rounded-md border border-input bg-background px-3 py-2 text-sm"
              {...register("gender")}
            >
              <option value="">—</option>
              <option value="male">{settings.male}</option>
              <option value="female">{settings.female}</option>
            </select>
          </SettingsField>
        </div>
        <SettingsField
          label={settings.address}
          htmlFor="address"
          error={errors.address?.message}
          className="mt-4"
        >
          <Input id="address" {...register("address")} />
        </SettingsField>
      </SettingsSectionCard>

      <SettingsSectionCard icon={ShieldCheck} title={settings.accountSection}>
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
