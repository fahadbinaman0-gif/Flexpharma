"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CircleAlert, CircleCheck } from "lucide-react";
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
import { forgotPasswordSchema, type ForgotPasswordFormValues } from "@/lib/validation/onboarding";
import { requestPasswordResetAction } from "@/lib/server/auth-actions";

/** Forgot password: sends a Supabase password-reset email. */
export default function ForgotPasswordPage() {
  const { t } = useLanguage();
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [isPending, startTransition] = useTransition();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ForgotPasswordFormValues>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: "" },
  });

  const onSubmit = (values: ForgotPasswordFormValues) => {
    setError(null);
    startTransition(async () => {
      const formData = new FormData();
      formData.set("email", values.email);
      const result = await requestPasswordResetAction(formData);
      if (!result.ok) setError(result.error);
      else setSent(true);
    });
  };

  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <CardTitle>{t.auth.forgotPasswordTitle}</CardTitle>
        <CardDescription>{t.auth.forgotPasswordSubtitle}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        {error ? (
          <div role="alert" className="flex gap-2.5 rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-sm leading-relaxed text-destructive">
            <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <p>{error}</p>
          </div>
        ) : null}

        {sent ? (
          <div role="status" className="flex gap-2.5 rounded-xl border border-brand-200 bg-brand-50 p-3 text-sm leading-relaxed text-brand-900 dark:text-brand-300">
            <CircleCheck className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <p>{t.auth.resetLinkSent}</p>
          </div>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
            <div className="flex flex-col gap-2">
              <Label htmlFor="email">{t.auth.email}</Label>
              <Input
                id="email"
                type="email"
                autoComplete="email"
                placeholder="owner@pharmacy.com"
                aria-invalid={Boolean(errors.email)}
                {...register("email")}
              />
              {errors.email ? (
                <p role="alert" className="text-xs text-destructive">
                  {errors.email.message}
                </p>
              ) : null}
            </div>
            <Button type="submit" className="w-full" disabled={isPending}>
              {isPending ? "…" : t.auth.forgotPasswordButton}
            </Button>
          </form>
        )}

        <p className="text-center text-sm">
          <Link href="/login" className="font-medium text-brand-700 hover:underline">
            ← {t.auth.backToLogin}
          </Link>
        </p>
      </CardContent>
    </Card>
  );
}
