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
  supplierSchema,
  type SupplierFormValues,
} from "@/lib/validation/purchases";
import {
  createSupplierAction,
  updateSupplierAction,
} from "@/lib/server/purchase-actions";

/**
 * Supplier form (Phase 4) — used for both adding and editing.
 * The outstanding balance is never typed here: it is calculated
 * from purchases minus payments.
 */
export function SupplierForm({
  supplierId,
  defaultValues,
}: {
  supplierId?: string;
  defaultValues?: Partial<SupplierFormValues>;
}) {
  const { t } = useLanguage();
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<SupplierFormValues>({
    resolver: zodResolver(supplierSchema),
    defaultValues: {
      name: defaultValues?.name ?? "",
      phone: defaultValues?.phone ?? "",
      contactPerson: defaultValues?.contactPerson ?? "",
      address: defaultValues?.address ?? "",
    },
  });

  const onSubmit = (values: SupplierFormValues) => {
    setError(null);
    startTransition(async () => {
      const formData = new FormData();
      for (const [key, value] of Object.entries(values)) {
        formData.set(key, value ?? "");
      }
      const result = supplierId
        ? await updateSupplierAction(supplierId, formData)
        : await createSupplierAction(formData);
      if (!result.ok) setError(result.error);
      // On success the action redirects.
    });
  };

  const field = (
    id: keyof SupplierFormValues,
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

  const p = t.purchases;
  return (
    <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
      {error ? (
        <div
          role="alert"
          className="flex gap-2.5 rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-sm leading-relaxed text-destructive"
        >
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p>{error}</p>
        </div>
      ) : null}

      {field(
        "name",
        p.supplierName,
        <Input id="name" aria-invalid={Boolean(errors.name)} {...register("name")} />,
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        {field(
          "phone",
          p.phone,
          <Input id="phone" type="tel" placeholder="01712345678" {...register("phone")} />,
        )}
        {field(
          "contactPerson",
          p.contactPerson,
          <Input id="contactPerson" {...register("contactPerson")} />,
        )}
      </div>
      {field(
        "address",
        p.address,
        <Input id="address" {...register("address")} />,
      )}

      <Button type="submit" className="h-11 w-full sm:w-auto" disabled={isPending}>
        {isPending ? "…" : p.saveSupplier}
      </Button>
    </form>
  );
}
