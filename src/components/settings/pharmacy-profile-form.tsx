"use client";

import { useEffect, useState, useTransition } from "react";
import Image from "next/image";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Building2, Clock, ImagePlus, Phone, UserRound } from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  SettingsField,
  SettingsSaveBar,
  SettingsSectionCard,
} from "@/components/settings/settings-section";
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
 * hours, plus the pharmacy logo (the photo shown in the top bar).
 * The logo option moved here from My account (user, 2026-12-09):
 * the top-bar circle links to this page, so this is where the
 * owner looks for it. Stays on the page after saving.
 */
export function PharmacyProfileForm({
  defaultValues,
  avatarUrl,
}: {
  defaultValues: PharmacyProfileFormValues;
  /** Current pharmacy logo (the owner's photo), shown in the top bar. */
  avatarUrl: string | null;
}) {
  const { t } = useLanguage();
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);

  useEffect(
    () => () => {
      if (avatarPreview) URL.revokeObjectURL(avatarPreview);
    },
    [avatarPreview],
  );

  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm<PharmacyProfileFormValues>({
    resolver: zodResolver(pharmacyProfileSchema),
    defaultValues,
  });

  const onAvatarChange = (file: File | null) => {
    setAvatarFile(file);
    setAvatarPreview((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return file ? URL.createObjectURL(file) : null;
    });
  };

  const onSubmit = (values: PharmacyProfileFormValues) => {
    setError(null);
    setSaved(false);
    startTransition(async () => {
      const formData = new FormData();
      for (const [key, value] of Object.entries(values)) {
        formData.set(key, value ?? "");
      }
      if (avatarFile) formData.set("avatar", avatarFile);
      const result = await updatePharmacyProfileAction(formData);
      if (!result.ok) setError(result.error);
      else {
        setSaved(true);
        toast.success(t.common.saved);
        setAvatarFile(null);
        setAvatarPreview((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return null;
        });
      }
    });
  };

  const field = (
    id: keyof PharmacyProfileFormValues,
    label: string,
    input: React.ReactNode,
  ) => (
    <SettingsField label={label} htmlFor={id} error={errors[id]?.message}>
      {input}
    </SettingsField>
  );

  const shownPhoto = avatarPreview ?? avatarUrl;
  const settings = t.pages.settings;
  return (
    <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
      <SettingsSectionCard icon={Building2} title={settings.profileTitle}>
        <div className="flex items-center gap-4">
          {shownPhoto ? (
            <Image
              src={shownPhoto}
              alt=""
              width={72}
              height={72}
              className="size-[72px] shrink-0 rounded-2xl object-cover ring-1 ring-border"
            />
          ) : (
            <span className="flex size-[72px] shrink-0 items-center justify-center rounded-2xl bg-brand-50 text-brand-700 dark:bg-brand-950/60 dark:text-brand-300">
              <UserRound className="size-8" aria-hidden="true" />
            </span>
          )}
          <div className="flex min-w-0 flex-col items-start gap-1.5">
            <span className="text-sm font-medium">{settings.pharmacyLogo}</span>
            <Label
              htmlFor="avatar"
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium transition-colors hover:border-brand-600 hover:text-brand-700"
            >
              <ImagePlus className="size-4" aria-hidden="true" />
              {settings.chooseLogo}
            </Label>
            <input
              id="avatar"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              onChange={(e) => onAvatarChange(e.target.files?.[0] ?? null)}
            />
            <p className="text-xs text-muted-foreground">{settings.logoHint}</p>
          </div>
        </div>
        <div className="mt-4">
          {field(
            "pharmacyName",
            settings.pharmacyName,
            <Input id="pharmacyName" {...register("pharmacyName")} />,
          )}
        </div>
      </SettingsSectionCard>

      <SettingsSectionCard icon={Phone} title={settings.contactSection}>
        <div className="grid gap-4 sm:grid-cols-2">
          {field(
            "phone",
            settings.phone,
            <Input id="phone" inputMode="tel" {...register("phone")} />,
          )}
          {field(
            "email",
            settings.email,
            <Input id="email" inputMode="email" {...register("email")} />,
          )}
        </div>
        <div className="mt-4">
          {field(
            "address",
            settings.address,
            <Input id="address" {...register("address")} />,
          )}
        </div>
      </SettingsSectionCard>

      <SettingsSectionCard icon={Clock} title={settings.detailsSection}>
        <div className="grid gap-4 sm:grid-cols-2">
          {field(
            "drugLicense",
            settings.drugLicense,
            <Input id="drugLicense" {...register("drugLicense")} />,
          )}
          {field(
            "proprietor",
            settings.proprietor,
            <Input id="proprietor" {...register("proprietor")} />,
          )}
        </div>
        <Controller
          name="openingHours"
          control={control}
          render={({ field }) => (
            <SettingsField
              label={settings.openingHours}
              htmlFor="openingHours"
              error={errors.openingHours?.message}
              className="mt-4"
            >
              <OpeningHoursField
                id="openingHours"
                value={field.value ?? ""}
                onChange={field.onChange}
                ariaInvalid={!!errors.openingHours}
              />
            </SettingsField>
          )}
        />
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
