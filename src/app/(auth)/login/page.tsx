"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CircleAlert, Crown, UserRound } from "lucide-react";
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
import { loginSchema, type LoginFormValues } from "@/lib/validation/auth";
import { signInAction } from "@/lib/server/auth-actions";

/**
 * Login — real Supabase Auth (Phase 2).
 * Submitting calls the server action, which signs in with Supabase and
 * redirects to /dashboard (or to onboarding when the user has no
 * pharmacy yet). Errors are shown on screen; nothing is faked.
 */
export default function LoginPage() {
  const { t } = useLanguage();
  const [error, setError] = useState<string | null>(null);
  const [asStaff, setAsStaff] = useState(
    () =>
      typeof window !== "undefined" &&
      new URLSearchParams(window.location.search).get("role") === "staff",
  );
  const [isPending, startTransition] = useTransition();

  // /auth/callback sends failed Google/email links back here with
  // ?error=auth_callback_failed — show a friendly message.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("error") === "auth_callback_failed") {
      setError(t.auth.googleFailed);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  const onSubmit = (values: LoginFormValues) => {
    setError(null);
    startTransition(async () => {
      const formData = new FormData();
      formData.set("email", values.email);
      formData.set("password", values.password);
      const result = await signInAction(formData);
      if (!result.ok) setError(result.error);
      // On success the action redirects, so no result arrives here.
    });
  };

  return (
    <Card className="w-full max-w-md overflow-hidden rounded-[1.75rem] border-brand-100 shadow-2xl shadow-brand-950/10 ring-1 ring-brand-100 dark:border-white/10 dark:ring-white/10">
      <CardHeader className="space-y-1.5 bg-gradient-to-br from-brand-50 to-transparent px-6 pt-6 dark:from-brand-950">
        <CardTitle className="text-xl font-bold tracking-tight">{t.auth.loginTitle}</CardTitle>
        <CardDescription>{t.auth.loginSubtitle}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4 px-6 pb-6">
        <div className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1" role="group" aria-label={t.auth.loginTitle}>
          {([[false, t.auth.loginAsOwner, Crown],[true, t.auth.loginAsStaff, UserRound]] as const).map(([value,label,Icon])=>(
            <button key={label} type="button" aria-pressed={asStaff===value} onClick={()=>setAsStaff(value)}
              className={asStaff===value?"flex h-10 items-center justify-center gap-1.5 rounded-lg bg-background text-sm font-semibold shadow-sm":"flex h-10 items-center justify-center gap-1.5 rounded-lg text-sm text-muted-foreground"}>
              <Icon className="size-4" aria-hidden="true" />{label}
            </button>))}
        </div>
        {asStaff ? <p className="rounded-xl bg-brand-50 p-3 text-sm leading-relaxed text-brand-900 dark:bg-brand-950 dark:text-brand-100">{t.auth.staffLoginHint}</p> : null}
        {error ? (
          <div
            role="alert"
            className="flex gap-2.5 rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-sm leading-relaxed text-destructive"
          >
            <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <p>{error}</p>
          </div>
        ) : null}

        <GoogleAuthButton onError={setError} />

        <form
          onSubmit={handleSubmit(onSubmit)}
          className="flex flex-col gap-3.5"
          noValidate
        >
          <div className="flex flex-col gap-2">
            <Label htmlFor="email">{t.auth.email}</Label>
            <Input
              className="h-11 rounded-xl bg-brand-50/50 px-3.5 dark:bg-white/5"
              id="email"
              type="email"
              autoComplete="email"
              placeholder={asStaff ? "staff@example.com" : "owner@pharmacy.com"}
              aria-invalid={Boolean(errors.email)}
              {...register("email")}
            />
            {errors.email ? (
              <p role="alert" className="text-xs text-destructive">
                {errors.email.message}
              </p>
            ) : null}
          </div>

          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <Label htmlFor="password">{t.auth.password}</Label>
              <Link
                href="/forgot-password"
                className="text-xs font-medium text-brand-700 hover:underline"
              >
                {t.auth.forgotPasswordLink}
              </Link>
            </div>
            <PasswordInput
              className="h-11 rounded-xl bg-brand-50/50 px-3.5 dark:bg-white/5"
              id="password"
              autoComplete="current-password"
              aria-invalid={Boolean(errors.password)}
              {...register("password")}
            />
            {errors.password ? (
              <p role="alert" className="text-xs text-destructive">
                {errors.password.message}
              </p>
            ) : null}
          </div>

          <Button type="submit" className="h-11 w-full rounded-full bg-gradient-to-r from-brand-700 to-brand-500 text-sm font-semibold shadow-lg shadow-brand-700/25 hover:from-brand-800 hover:to-brand-600" disabled={isPending}>
            {isPending ? "…" : t.auth.loginButton}
          </Button>
        </form>

        <p className="text-center text-sm text-muted-foreground">
          {t.auth.noAccount}{" "}
          <Link href="/register" className="font-medium text-brand-700 hover:underline">
            {t.auth.createAccountLink}
          </Link>
        </p>
      </CardContent>
    </Card>
  );
}
