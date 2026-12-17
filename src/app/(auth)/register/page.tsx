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
    <Card className="w-full max-w-md">
      <CardHeader>
        <CardTitle>{t.auth.registerTitle}</CardTitle>
        <CardDescription>{t.auth.registerSubtitle}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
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
          className="flex flex-col gap-4"
          noValidate
        >
          {field(
            "fullName",
            t.auth.fullName,
            <Input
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
              id="confirmPassword"
              autoComplete="new-password"
              aria-invalid={Boolean(errors.confirmPassword)}
              {...register("confirmPassword")}
            />,
          )}

          <Button type="submit" className="w-full" disabled={isPending}>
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
