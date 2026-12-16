"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CircleAlert } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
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
      <div className="flex flex-col gap-2">
        <Label htmlFor="currentPassword">
          {t.pages.settings.currentPassword}
        </Label>
        <PasswordInput
          id="currentPassword"
          autoComplete="current-password"
          aria-invalid={Boolean(errors.currentPassword)}
          {...register("currentPassword")}
        />
        {errors.currentPassword ? (
          <p role="alert" className="text-xs text-destructive">
            {errors.currentPassword.message}
          </p>
        ) : null}
        <Link
          href="/forgot-password"
          className="self-start text-sm font-medium text-brand-700 hover:underline"
        >
          {t.pages.settings.forgotCurrentPassword}
        </Link>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="newPassword">{t.pages.settings.newPassword}</Label>
        <PasswordInput
          id="newPassword"
          autoComplete="new-password"
          aria-invalid={Boolean(errors.password)}
          {...register("password")}
        />
        {errors.password ? (
          <p role="alert" className="text-xs text-destructive">
            {errors.password.message}
          </p>
        ) : null}
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="confirmNewPassword">{t.auth.confirmPassword}</Label>
        <PasswordInput
          id="confirmNewPassword"
          autoComplete="new-password"
          aria-invalid={Boolean(errors.confirmPassword)}
          {...register("confirmPassword")}
        />
        {errors.confirmPassword ? (
          <p role="alert" className="text-xs text-destructive">
            {errors.confirmPassword.message}
          </p>
        ) : null}
      </div>
      {error ? (
        <p
          role="alert"
          className="flex items-center gap-2 text-sm text-destructive"
        >
          <CircleAlert className="size-4" aria-hidden="true" /> {error}
        </p>
      ) : null}
      {saved ? (
        <p role="status" className="text-sm text-brand-700">
          {t.pages.settings.passwordChanged}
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
