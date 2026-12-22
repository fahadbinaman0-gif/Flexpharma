"use client";

import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Check, CircleAlert } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/ui/password-input";
import { useLanguage } from "@/lib/i18n/language-context";
import {
  resetStaffPasswordSchema,
  type ResetStaffPasswordFormValues,
} from "@/lib/validation/staff";
import { resetStaffPasswordAction } from "@/lib/server/staff-actions";

/**
 * Per-row password reset on the Staff page — Owner only.
 *
 * Collapsed it is a single "Reset password" button. Expanding it
 * shows one password field (with the eye button, so the Owner can
 * SEE the new password before telling it to the staff member) plus
 * Save/Cancel. On success the field clears and a green note says
 * the password was updated — the Owner then tells the new password
 * to the staff member in person or by phone; the app never sends it.
 */
export function StaffResetPasswordForm({ userId }: { userId: string }) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [isPending, startTransition] = useTransition();

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ResetStaffPasswordFormValues>({
    resolver: zodResolver(resetStaffPasswordSchema),
    defaultValues: { userId, password: "" },
  });

  const onSubmit = (values: ResetStaffPasswordFormValues) => {
    setError(null);
    setSaved(false);
    startTransition(async () => {
      const formData = new FormData();
      formData.set("userId", values.userId);
      formData.set("password", values.password);
      const result = await resetStaffPasswordAction(formData);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      reset({ userId, password: "" });
      setSaved(true);
      toast.success(t.common.saved);
    });
  };

  const p = t.staff;
  if (!open) {
    return (
      <Button
        type="button"
        variant="secondary"
        size="sm"
        onClick={() => {
          setOpen(true);
          setSaved(false);
          setError(null);
        }}
      >
        {p.resetPassword}
      </Button>
    );
  }

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      className="flex w-full min-w-0 max-w-56 flex-col gap-2"
      noValidate
    >
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`reset-password-${userId}`}>{p.newPassword}</Label>
        <PasswordInput
          id={`reset-password-${userId}`}
          autoComplete="new-password"
          aria-invalid={Boolean(errors.password)}
          {...register("password")}
        />
        {errors.password ? (
          <p role="alert" className="text-xs text-destructive">
            {errors.password.message}
          </p>
        ) : null}
        <p className="text-xs leading-relaxed text-muted-foreground">
          {p.resetPasswordHint}
        </p>
      </div>
      {error ? (
        <div
          role="alert"
          className="flex gap-2 rounded-xl border border-destructive/30 bg-destructive/10 p-2 text-xs leading-relaxed text-destructive"
        >
          <CircleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          <p>{error}</p>
        </div>
      ) : null}
      {saved ? (
        <p
          role="status"
          className="flex items-center gap-1.5 text-xs font-medium text-brand-700"
        >
          <Check className="size-3.5" aria-hidden="true" />
          {p.passwordReset}
        </p>
      ) : null}
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={isPending}>
          {isPending ? t.common.saving : t.common.save}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => {
            setOpen(false);
            setError(null);
            setSaved(false);
            reset({ userId, password: "" });
          }}
        >
          {t.common.cancel}
        </Button>
      </div>
    </form>
  );
}
