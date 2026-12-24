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
import { PasswordInput } from "@/components/ui/password-input";
import { GoogleAuthButton } from "@/components/auth/google-auth-button";
import { useLanguage } from "@/lib/i18n/language-context";
import { registerSchema, type RegisterFormValues } from "@/lib/validation/auth";
import { signUpAction } from "@/lib/server/auth-actions";

/**
 * Registration — real Supabase Auth (Phase 2).
 * Creates the auth account (email + password, with full name / phone /
 * pharmacy name stored as user metadata for the onboarding step).
 * The pharmacy organization itself is created on the next screen
 * (onboarding), never here. If email confirmation is on, the user is
 * told to check their email instead of being silently signed in.
 */
export default function RegisterPage() {
  const { t } = useLanguage();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      fullName: "",
      pharmacyName: "",
      phone: "",
      email: "",
      password: "",
      confirmPassword: "",
    },
  });

  const onSubmit = (values: RegisterFormValues) => {
    setError(null);
    setNotice(null);
    startTransition(async () => {
      const formData = new FormData();
      for (const [key, value] of Object.entries(values)) {
        formData.set(key, value);
      }
      const result = await signUpAction(formData);
      if (!result.ok) setError(result.error);
      else if (result.message) setNotice(result.message);
      // On success with a session the action redirects to onboarding.
    });
  };

  const field = (
    id: keyof RegisterFormValues,
    label: string,
    input: React.ReactNode,
  ) => (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>
      {input}
      {errors[id] ? (
        <p role="alert" className="text-xs text-destructive">
          {errors[id]?.message}
        </p>
      ) : null}
    </div>
  );

  return (
    <Card className="w-full max-w-md overflow-hidden rounded-[1.75rem] border-brand-100 shadow-2xl shadow-brand-950/10 ring-1 ring-brand-100 dark:border-white/10 dark:ring-white/10">
      <CardHeader className="space-y-1.5 bg-gradient-to-br from-brand-50 to-transparent px-6 pt-6 dark:from-brand-950">
        <CardTitle className="text-xl font-bold tracking-tight">{t.auth.registerTitle}</CardTitle>
        <CardDescription>{t.auth.registerSubtitle}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4 px-6 pb-6">
        {error ? (
          <div
            role="alert"
            className="flex gap-2.5 rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-sm leading-relaxed text-destructive"
          >
            <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <p>{error}</p>
          </div>
        ) : null}

        {notice ? (
          <div
            role="status"
            className="flex gap-2.5 rounded-xl border border-brand-200 bg-brand-50 p-3 text-sm leading-relaxed text-brand-900 dark:text-brand-300"
          >
            <CircleCheck className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <p>{notice}</p>
          </div>
        ) : null}

        <GoogleAuthButton onError={setError} />

        <form
          onSubmit={handleSubmit(onSubmit)}
          className="flex flex-col gap-3.5"
          noValidate
        >
          {field(
            "fullName",
            t.auth.fullName,
            <Input
              className="h-11 rounded-xl bg-brand-50/50 px-3.5 dark:bg-white/5"
              id="fullName"
              autoComplete="name"
              aria-invalid={Boolean(errors.fullName)}
              {...register("fullName")}
            />,
          )}
          {field(
            "pharmacyName",
            t.auth.pharmacyName,
            <Input
              className="h-11 rounded-xl bg-brand-50/50 px-3.5 dark:bg-white/5"
              id="pharmacyName"
              autoComplete="organization"
              aria-invalid={Boolean(errors.pharmacyName)}
              {...register("pharmacyName")}
            />,
          )}
          {field(
            "phone",
            t.auth.phone,
            <Input
              className="h-11 rounded-xl bg-brand-50/50 px-3.5 dark:bg-white/5"
              id="phone"
              type="tel"
              autoComplete="tel"
              placeholder="01712345678"
              aria-invalid={Boolean(errors.phone)}
              {...register("phone")}
            />,
          )}
          {field(
            "email",
            t.auth.email,
            <Input
              className="h-11 rounded-xl bg-brand-50/50 px-3.5 dark:bg-white/5"
              id="email"
              type="email"
              autoComplete="email"
              placeholder="owner@pharmacy.com"
              aria-invalid={Boolean(errors.email)}
              {...register("email")}
            />,
          )}
          {field(
            "password",
            t.auth.password,
            <PasswordInput
              className="h-11 rounded-xl bg-brand-50/50 px-3.5 dark:bg-white/5"
              id="password"
              autoComplete="new-password"
              aria-invalid={Boolean(errors.password)}
              {...register("password")}
            />,
          )}
          {field(
            "confirmPassword",
            t.auth.confirmPassword,
            <PasswordInput
              className="h-11 rounded-xl bg-brand-50/50 px-3.5 dark:bg-white/5"
              id="confirmPassword"
              autoComplete="new-password"
              aria-invalid={Boolean(errors.confirmPassword)}
              {...register("confirmPassword")}
            />,
          )}

          <Button type="submit" className="h-11 w-full rounded-full bg-gradient-to-r from-brand-700 to-brand-500 text-sm font-semibold shadow-lg shadow-brand-700/25 hover:from-brand-800 hover:to-brand-600" disabled={isPending}>
            {isPending ? "…" : t.auth.registerButton}
          </Button>
        </form>

        <p className="text-center text-sm text-muted-foreground">
          {t.auth.haveAccount}{" "}
          <Link href="/login" className="font-medium text-brand-700 hover:underline">
            {t.auth.loginLink}
          </Link>
        </p>
      </CardContent>
    </Card>
  );
}
