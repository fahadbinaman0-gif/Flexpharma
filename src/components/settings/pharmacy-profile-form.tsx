"use client";

import { useEffect, useState, useTransition } from "react";
import Image from "next/image";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  BadgeCheck,
  Building2,
  Clock,
  ImagePlus,
  Mail,
  MapPin,
  Phone,
  Store,
  UserRound,
} from "lucide-react";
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

  const watchedName = useWatch({ control, name: "pharmacyName" });
  const watchedAddress = useWatch({ control, name: "address" });
  const shownPhoto = avatarPreview ?? avatarUrl;
  const settings = t.pages.settings;
  const cardClass =
    "overflow-hidden rounded-[1.5rem] border-slate-200/80 bg-gradient-to-b from-white to-slate-50/70 shadow-[0_16px_36px_-20px_rgb(10_43_67/0.35)] dark:border-white/10 dark:from-slate-900 dark:to-slate-950";
  const inputClass =
    "h-12 rounded-2xl border-slate-200 bg-white pl-12 pr-3.5 font-medium shadow-[0_10px_24px_-18px_rgb(10_43_67/0.5),inset_0_1px_0_rgb(255_255_255/0.9)] outline-none transition placeholder:text-slate-400 hover:border-teal-300 focus-visible:border-teal-500 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-teal-500/15 dark:border-white/10 dark:bg-white/5 dark:hover:border-teal-500/50";
  const iconTile = (tone: string, Icon: typeof Phone) => (
    <span
      aria-hidden="true"
      className={`pointer-events-none absolute left-2 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-xl bg-gradient-to-br text-white shadow-[0_8px_16px_-8px_rgb(10_43_67/0.7),inset_0_1px_0_rgb(255_255_255/0.35)] ${tone}`}
    >
      <Icon className="size-4" />
    </span>
  );
  const boxed = (tone: string, Icon: typeof Phone, input: React.ReactNode) => (
    <span className="relative block min-w-0">
      {iconTile(tone, Icon)}
      {input}
    </span>
  );
  return (
    <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
      {/* Pharmacy identity hero */}
      <section className="relative min-w-0 overflow-hidden rounded-[1.75rem] bg-gradient-to-br from-[#0a2b43] via-[#0d3d56] to-teal-600 p-5 text-white shadow-[0_20px_44px_-18px_rgb(10_43_67/0.65)]">
        <span aria-hidden="true" className="pointer-events-none absolute -right-8 -top-10 size-36 rounded-full bg-white/10 blur-2xl" />
        <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-px bg-white/40" />
        <span aria-hidden="true" className="pointer-events-none absolute -bottom-12 -left-8 size-32 rounded-full bg-teal-300/20 blur-2xl" />
        <div className="relative flex min-w-0 items-center gap-4">
          {shownPhoto ? (
            <Image
              src={shownPhoto}
              alt=""
              width={72}
              height={72}
              className="size-[72px] shrink-0 rounded-2xl object-cover ring-1 ring-inset ring-white/40"
            />
          ) : (
            <span className="flex size-[72px] shrink-0 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-inset ring-white/30 backdrop-blur">
              <Store className="size-8" aria-hidden="true" />
            </span>
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-lg font-bold tracking-tight">
              {watchedName || settings.profileTitle}
            </p>
            {watchedAddress ? (
              <p className="mt-0.5 flex min-w-0 items-center gap-1 text-sm text-white/75">
                <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">{watchedAddress}</span>
              </p>
            ) : null}
            <Label
              htmlFor="avatar"
              className="mt-2.5 inline-flex max-w-full cursor-pointer items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-xs font-bold text-[#0a2b43] shadow-[0_10px_20px_-10px_rgb(0_0_0/0.55)] transition hover:bg-teal-50"
            >
              <ImagePlus className="size-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">{settings.chooseLogo}</span>
            </Label>
            <input
              id="avatar"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              onChange={(e) => onAvatarChange(e.target.files?.[0] ?? null)}
            />
          </div>
        </div>
        <p className="relative mt-3 text-xs text-white/65">
          {settings.pharmacyLogo} · {settings.logoHint}
        </p>
      </section>

      <SettingsSectionCard
        icon={Building2}
        title={settings.profileTitle}
        className={cardClass}
        tone="from-teal-600 to-emerald-500"
      >
        {field(
          "pharmacyName",
          settings.pharmacyName,
          boxed(
            "from-teal-600 to-emerald-500",
            Store,
            <Input
              id="pharmacyName"
              aria-invalid={!!errors.pharmacyName}
              className={inputClass}
              {...register("pharmacyName")}
            />,
          ),
        )}
      </SettingsSectionCard>

      <SettingsSectionCard
        icon={Phone}
        title={settings.contactSection}
        className={cardClass}
        tone="from-violet-600 to-purple-500"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          {field(
            "phone",
            settings.phone,
            boxed(
              "from-violet-600 to-purple-500",
              Phone,
              <Input
                id="phone"
                inputMode="tel"
                placeholder="01712345678"
                aria-invalid={!!errors.phone}
                className={inputClass}
                {...register("phone")}
              />,
            ),
          )}
          {field(
            "email",
            settings.email,
            boxed(
              "from-blue-600 to-sky-500",
              Mail,
              <Input
                id="email"
                inputMode="email"
                aria-invalid={!!errors.email}
                className={inputClass}
                {...register("email")}
              />,
            ),
          )}
        </div>
        <div className="mt-4">
          {field(
            "address",
            settings.address,
            boxed(
              "from-rose-500 to-pink-500",
              MapPin,
              <Input
                id="address"
                aria-invalid={!!errors.address}
                className={inputClass}
                {...register("address")}
              />,
            ),
          )}
        </div>
      </SettingsSectionCard>

      <SettingsSectionCard
        icon={Clock}
        title={settings.detailsSection}
        className={cardClass}
        tone="from-amber-500 to-orange-500"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          {field(
            "drugLicense",
            settings.drugLicense,
            boxed(
              "from-amber-500 to-orange-500",
              BadgeCheck,
              <Input
                id="drugLicense"
                aria-invalid={!!errors.drugLicense}
                className={inputClass}
                {...register("drugLicense")}
              />,
            ),
          )}
          {field(
            "proprietor",
            settings.proprietor,
            boxed(
              "from-emerald-600 to-teal-500",
              UserRound,
              <Input
                id="proprietor"
                aria-invalid={!!errors.proprietor}
                className={inputClass}
                {...register("proprietor")}
              />,
            ),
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
