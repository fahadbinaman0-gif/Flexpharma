"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CircleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useLanguage } from "@/lib/i18n/language-context";
import {
  branchSchema,
  type BranchFormValues,
} from "@/lib/validation/branches";
import { createBranchAction } from "@/lib/server/branch-actions";

/**
 * Branch create form (Phase 12) — Owner + Manager.
 * On success the action redirects back to /branches, so the new branch
 * appears in the list. On failure the server's message is shown here
 * (including the plan-limit message).
 */
export function BranchForm() {
  const { t } = useLanguage();
  const [error, setError] = useState<{
    message: string;
    upgradeLink?: boolean;
  } | null>(null);
  const [isPending, startTransition] = useTransition();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<BranchFormValues>({
    resolver: zodResolver(branchSchema),
    defaultValues: { name: "", address: "", phone: "" },
  });

  const onSubmit = (values: BranchFormValues) => {
    setError(null);
    startTransition(async () => {
      const formData = new FormData();
      formData.set("name", values.name);
      formData.set("address", values.address ?? "");
      formData.set("phone", values.phone ?? "");
      const result = await createBranchAction(formData);
      if (!result.ok)
        setError({
          message: result.error,
          upgradeLink: result.upgradeLink,
        });
      // On success the action redirects.
    });
  };

  const field = (
    name: "name" | "address" | "phone",
    label: string,
    input: React.ReactNode,
  ) => (
    <div className="flex min-w-0 flex-col gap-1.5">
      <Label htmlFor={name}>{label}</Label>
      {input}
      {errors[name] ? (
        <p role="alert" className="text-xs text-destructive">
          {errors[name]?.message}
        </p>
      ) : null}
    </div>
  );

  const p = t.branches;
  return (
    <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-3.5" noValidate>
      {error ? (
        <div
          role="alert"
          className="flex gap-2.5 rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-sm leading-relaxed text-destructive"
        >
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {/*
            Plan-limit error: "Upgrade your plan" is a link to the
            subscription page (user, 2026-12-04), so the user can
            upgrade from the alert instead of hunting for the page.
            The split is guarded — any other error renders as plain
            text, link or not.
          */}
          {error.upgradeLink &&
          error.message.split("Upgrade your plan").length === 2 ? (
            <p>
              {error.message.split("Upgrade your plan")[0]}
              <Link
                href="/settings/subscription"
                className="font-medium underline underline-offset-2 hover:text-destructive/80"
              >
                Upgrade your plan
              </Link>
              {error.message.split("Upgrade your plan")[1]}
            </p>
          ) : (
            <p>{error.message}</p>
          )}
        </div>
      ) : null}

      <div className="grid gap-3.5 sm:grid-cols-2">
        {field(
          "name",
          p.branchName,
          <Input
            id="name"
            className="h-11 rounded-xl bg-white shadow-sm dark:bg-white/5"
            aria-invalid={Boolean(errors.name)}
            {...register("name")}
          />,
        )}
        {field(
          "phone",
          p.phone,
          <Input
            id="phone"
            type="tel"
            className="h-11 rounded-xl bg-white shadow-sm dark:bg-white/5"
            placeholder="01712345678"
            aria-invalid={Boolean(errors.phone)}
            {...register("phone")}
          />,
        )}
      </div>
      {field(
        "address",
        p.address,
        <Input id="address" className="h-11 rounded-xl bg-white shadow-sm dark:bg-white/5" aria-invalid={Boolean(errors.address)} {...register("address")} />,
      )}

      <Button type="submit" className="h-11 w-full rounded-xl bg-gradient-to-r from-[#0b5578] to-teal-600 font-semibold text-white shadow-[0_12px_24px_-10px_rgb(11_85_120/0.7)] hover:from-[#0a4a69] hover:to-teal-700 sm:w-auto sm:px-6" disabled={isPending}>
        {isPending ? p.creating : p.createBranch}
      </Button>
    </form>
  );
}
