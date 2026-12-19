"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { KeyRound } from "lucide-react";
import { toast } from "sonner";
import {
  SettingsField,
  SettingsSaveBar,
  SettingsSectionCard,
} from "@/components/settings/settings-section";
import { PasswordInput } from "@/components/ui/password-input";
import { useLanguage } from "@/lib/i18n/language-context";
import {
  changePasswordSchema,
  type ChangePasswordFormValues,
} from "@/lib/validation/onboarding";
import { changePasswordAction } from "@/lib/server/auth-actions";

/**
 * Change password (Settings → My account) — the signed-in user proves
 * their current password, then sets a new one. If they have forgotten
 * the current password, the link under that field goes to the public
 * /forgot-password page, which emails a reset link (the proxy does
 * not redirect signed-in users away from it).
 */
export function ChangePasswordForm() {
  const { t } = useLanguage();
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [isPending, startTransition] = useTransition();

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ChangePasswordFormValues>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { currentPassword: "", password: "", confirmPassword: "" },
  });

  const onSubmit = (values: ChangePasswordFormValues) => {
    setError(null);
    setSaved(false);
    startTransition(async () => {
      const formData = new FormData();
      formData.set("currentPassword", values.currentPassword);
      formData.set("password", values.password);
      formData.set("confirmPassword", values.confirmPassword);
      const result = await changePasswordAction(formData);
      if (!result.ok) setError(result.error);
      else {
        setSaved(true);
        toast.success(t.common.saved);
        reset();
      }
    });
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
      <SettingsSectionCard
        icon={KeyRound}
        title={t.pages.settings.changePasswordTitle}
      >
        <div className="flex flex-col gap-4">
          <SettingsField
            label={t.pages.settings.currentPassword}
            htmlFor="currentPassword"
            error={errors.currentPassword?.message}
          >
            <PasswordInput
              id="currentPassword"
              autoComplete="current-password"
              aria-invalid={Boolean(errors.currentPassword)}
              {...register("currentPassword")}
            />
            <Link
              href="/forgot-password"
              className="self-start text-sm font-medium text-brand-700 hover:underline dark:text-brand-300"
            >
              {t.pages.settings.forgotCurrentPassword}
            </Link>
          </SettingsField>
          <div className="grid gap-4 sm:grid-cols-2">
            <SettingsField
              label={t.pages.settings.newPassword}
              htmlFor="newPassword"
              error={errors.password?.message}
            >
              <PasswordInput
                id="newPassword"
                autoComplete="new-password"
                aria-invalid={Boolean(errors.password)}
                {...register("password")}
              />
            </SettingsField>
            <SettingsField
              label={t.auth.confirmPassword}
              htmlFor="confirmNewPassword"
              error={errors.confirmPassword?.message}
            >
              <PasswordInput
                id="confirmNewPassword"
                autoComplete="new-password"
                aria-invalid={Boolean(errors.confirmPassword)}
                {...register("confirmPassword")}
              />
            </SettingsField>
          </div>
        </div>
      </SettingsSectionCard>
      <SettingsSaveBar
        pending={isPending}
        saveLabel={t.common.save}
        savingLabel={t.common.saving}
        error={error}
        savedLabel={saved ? t.pages.settings.passwordChanged : null}
      />
    </form>
  );
}
