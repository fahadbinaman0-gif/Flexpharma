"use client";

import { useState, useTransition } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CircleAlert, ShieldCheck, UserRound, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/ui/password-input";
import { useLanguage } from "@/lib/i18n/language-context";
import {
  createStaffSchema,
  type CreateStaffFormValues,
} from "@/lib/validation/staff";
import { createStaffAction } from "@/lib/server/staff-actions";

/**
 * Staff creation form (Phase 11, redesigned 2026-12-01) — Owner only.
 * The Owner sets the staff member's password here and tells it to
 * them — no invite email is sent. On success the action redirects
 * back to /staff, so the new member appears in the list. On failure
 * the server's message is shown here (including the plan-limit message).
 */
export function StaffCreateForm() {
  const { t } = useLanguage();
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const {
    register,
    handleSubmit,
    setValue,
    control,
    formState: { errors },
  } = useForm<CreateStaffFormValues>({
    resolver: zodResolver(createStaffSchema),
    defaultValues: { name: "", email: "", role: "staff", password: "" },
  });

  const role = useWatch({ control, name: "role" });

  const onSubmit = (values: CreateStaffFormValues) => {
    setError(null);
    startTransition(async () => {
      const formData = new FormData();
      formData.set("name", values.name);
      formData.set("email", values.email);
      formData.set("role", values.role);
      formData.set("password", values.password);
      const result = await createStaffAction(formData);
      if (!result.ok) setError(result.error);
      // On success the action redirects.
    });
  };

  const p = t.staff;
  return (
    <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-3" noValidate>
      {error ? (
        <div
          role="alert"
          className="flex gap-2.5 rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-sm leading-relaxed text-destructive"
        >
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p>{error}</p>
        </div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Label htmlFor="name">{p.name}</Label>
          <Input
            id="name"
            className="h-11 rounded-xl bg-white shadow-sm dark:bg-white/5"
            placeholder={p.namePlaceholder}
            aria-invalid={Boolean(errors.name)}
            {...register("name")}
          />
          {errors.name ? (
            <p role="alert" className="text-xs text-destructive">
              {errors.name.message}
            </p>
          ) : null}
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="email">{p.email}</Label>
          <Input
            id="email"
            className="h-11 rounded-xl bg-white shadow-sm dark:bg-white/5"
            type="email"
            placeholder={p.emailPlaceholder}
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
          <Label>{p.role}</Label>
          <input type="hidden" {...register("role")} />
          <div className="grid grid-cols-2 gap-1 rounded-2xl bg-slate-100 p-1 ring-1 ring-inset ring-slate-200/70 dark:bg-white/5 dark:ring-white/10" role="group" aria-label={p.role}>
            {(
              [
                ["staff", p.roles.staff, UserRound],
                ["manager", p.roles.manager, ShieldCheck],
              ] as const
            ).map(([value, label, Icon]) => (
              <button
                key={value}
                type="button"
                aria-pressed={role === value}
                onClick={() => setValue("role", value)}
                className={
                  role === value
                    ? "flex h-10 min-w-0 items-center justify-center gap-1.5 rounded-xl bg-white text-sm font-semibold text-slate-800 shadow-sm dark:bg-slate-900 dark:text-white"
                    : "flex h-10 min-w-0 items-center justify-center gap-1.5 rounded-xl text-sm font-medium text-muted-foreground"
                }
              >
                <Icon className="size-4" aria-hidden="true" />
                {label}
              </button>
            ))}
          </div>
          {errors.role ? (
            <p role="alert" className="text-xs text-destructive">
              {errors.role.message}
            </p>
          ) : null}
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="password">{p.password}</Label>
          <PasswordInput
            id="password"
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
            {p.passwordHint}
          </p>
        </div>
      </div>

      <Button type="submit" className="h-11 w-full rounded-xl bg-gradient-to-r from-[#3b2d8f] to-[#0b5578] font-semibold text-white shadow-[0_12px_24px_-10px_rgb(59_45_143/0.7)] hover:from-[#33267d] hover:to-[#0a4a69] sm:w-auto sm:px-6" disabled={isPending}>
        <UserPlus className="size-4" aria-hidden="true" />
        {isPending ? p.adding : p.add}
      </Button>
    </form>
  );
}
