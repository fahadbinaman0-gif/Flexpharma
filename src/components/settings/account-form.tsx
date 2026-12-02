"use client";

import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CircleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useLanguage } from "@/lib/i18n/language-context";
import {
  accountNameSchema,
  type AccountNameFormValues,
} from "@/lib/validation/settings";
import { updateMyNameAction } from "@/lib/server/settings-actions";

/**
 * My account form (Settings) — the signed-in user edits their own
 * display name. Email and role are shown read-only: email is the
 * login identity and role is set by the Owner.
 */
export function AccountForm({
  defaultValues,
  email,
  role,
}: {
  defaultValues: AccountNameFormValues;
  email: string;
  role: string;
}) {
  const { t } = useLanguage();
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [isPending, startTransition] = useTransition();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<AccountNameFormValues>({
    resolver: zodResolver(accountNameSchema),
    defaultValues,
  });

  const onSubmit = (values: AccountNameFormValues) => {
    setError(null);
    setSaved(false);
    startTransition(async () => {
      const formData = new FormData();
      for (const [key, value] of Object.entries(values)) {
        formData.set(key, value ?? "");
      }
      const result = await updateMyNameAction(formData);
      if (!result.ok) setError(result.error);
      else setSaved(true);
    });
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <Label htmlFor="fullName">{t.pages.settings.fullName}</Label>
        <Input id="fullName" {...register("fullName")} />
        {errors.fullName ? (
          <p role="alert" className="text-xs text-destructive">
            {errors.fullName?.message}
          </p>
        ) : null}
      </div>
      <div className="flex flex-col gap-2">
        <Label>{t.pages.settings.email}</Label>
        <p className="text-sm">{email}</p>
      </div>
      <div className="flex flex-col gap-2">
        <Label>{t.pages.settings.role}</Label>
        <p className="text-sm capitalize">{role}</p>
      </div>
      {error ? (
        <p role="alert" className="flex items-center gap-2 text-sm text-destructive">
          <CircleAlert className="size-4" aria-hidden="true" /> {error}
        </p>
      ) : null}
      {saved ? (
        <p role="status" className="text-sm text-green-700">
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
