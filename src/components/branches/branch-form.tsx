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
  const [error, setError] = useState<string | null>(null);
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
      if (!result.ok) setError(result.error);
      // On success the action redirects.
    });
  };

  const field = (
    name: "name" | "address" | "phone",
    label: string,
    input: React.ReactNode,
  ) => (
    <div className="flex flex-col gap-2">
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
    <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
      {error ? (
        <div
          role="alert"
          className="flex gap-2.5 rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm leading-relaxed text-destructive"
        >
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p>{error}</p>
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        {field(
          "name",
          p.branchName,
          <Input
            id="name"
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
            placeholder="01712345678"
            aria-invalid={Boolean(errors.phone)}
            {...register("phone")}
          />,
        )}
      </div>
      {field(
        "address",
        p.address,
        <Input id="address" aria-invalid={Boolean(errors.address)} {...register("address")} />,
      )}

      <Button type="submit" className="w-full sm:w-auto" disabled={isPending}>
        {isPending ? p.creating : p.createBranch}
      </Button>
    </form>
  );
}
