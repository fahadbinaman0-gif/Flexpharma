"use client";

import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CircleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { stickySaveBarClass } from "@/components/ui/sticky-save-bar";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/lib/i18n/language-context";
import {
  customerSchema,
  type CustomerFormValues,
} from "@/lib/validation/customers";
import {
  createCustomerAction,
  updateCustomerAction,
} from "@/lib/server/customer-actions";

/**
 * Customer form (Phase 16) — used for both adding and editing.
 * A due balance is never typed here: it is calculated from sales
 * minus payments (once the owner decides on baki).
 */
export function CustomerForm({
  customerId,
  defaultValues,
}: {
  customerId?: string;
  defaultValues?: Partial<CustomerFormValues>;
}) {
  const { t } = useLanguage();
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<CustomerFormValues>({
    resolver: zodResolver(customerSchema),
    defaultValues: {
      name: defaultValues?.name ?? "",
      phone: defaultValues?.phone ?? "",
      address: defaultValues?.address ?? "",
      notes: defaultValues?.notes ?? "",
      customerType: defaultValues?.customerType ?? "regular",
    },
  });

  const onSubmit = (values: CustomerFormValues) => {
    setError(null);
    startTransition(async () => {
      const formData = new FormData();
      for (const [key, value] of Object.entries(values)) {
        formData.set(key, value ?? "");
      }
      const result = customerId
        ? await updateCustomerAction(customerId, formData)
        : await createCustomerAction(formData);
      if (!result.ok) setError(result.error);
      // On success the action redirects.
    });
  };

  const field = (
    id: keyof CustomerFormValues,
    label: string,
    input: React.ReactNode,
  ) => (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {input}
      {errors[id] ? (
        <p role="alert" className="text-xs text-destructive">
          {errors[id]?.message}
        </p>
      ) : null}
    </div>
  );

  const p = t.customers;
  return (
    <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-3.5" noValidate>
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
        p.customerName,
        <Input id="name" autoComplete="name" aria-invalid={Boolean(errors.name)} {...register("name")} />,
      )}
      {field(
        "phone",
        p.phone,
        <Input id="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="01712345678" {...register("phone")} />,
      )}
      {field(
        "address",
        p.address,
        <Input id="address" autoComplete="street-address" {...register("address")} />,
      )}
      {field(
        "customerType",
        p.customerType,
        <select
          id="customerType"
          aria-invalid={Boolean(errors.customerType)}
          className="flex h-10 w-full min-w-0 rounded-md border border-input bg-background px-3 py-2 text-sm"
          {...register("customerType")}
        >
          <option value="regular">{p.typeRegular}</option>
          <option value="credit">{p.typeCredit}</option>
        </select>,
      )}
      <p className="-mt-2 text-xs leading-relaxed text-muted-foreground">
        {p.typeHint}
      </p>
      {field(
        "notes",
        p.notes,
        <Input id="notes" {...register("notes")} />,
      )}

      {/* Sticky save bar: reachable without scrolling back down. */}
      <div className={cn(stickySaveBarClass, "mt-1 flex items-center justify-end gap-3")}>
        <Button type="submit" className="w-full sm:w-auto" disabled={isPending}>
          {isPending ? "…" : p.saveCustomer}
        </Button>
      </div>
    </form>
  );
}
