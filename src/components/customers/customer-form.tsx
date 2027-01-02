"use client";

import { useState, useTransition } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  CircleAlert,
  LoaderCircle,
  MapPin,
  NotebookPen,
  UserRound,
} from "lucide-react";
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
 * Customer form — used for both adding and editing.
 * Neutral professional design (owner, 2027-01-01): white/slate surfaces,
 * deep navy text, one teal accent for focus / selected type / save.
 * No rainbow icon tiles, no gradient hero. A due balance is never typed
 * here: it is calculated from sales minus payments.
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
    control,
    setValue,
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

  const watchedName = useWatch({ control, name: "name" });
  const watchedType = useWatch({ control, name: "customerType" });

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

  const p = t.customers;
  const inputClass = (invalid: boolean) =>
    cn(
      "h-12 rounded-xl border-slate-300 bg-white pl-11 pr-3.5 text-[15px] text-[#0f2a3d] shadow-none outline-none transition placeholder:text-slate-400 hover:border-slate-400 focus-visible:border-teal-700 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-teal-700/15 dark:border-white/15 dark:bg-white/5 dark:text-white dark:placeholder:text-slate-500 dark:hover:border-white/30 dark:focus-visible:border-teal-500 dark:focus-visible:ring-teal-500/20",
      invalid &&
        "border-red-500 hover:border-red-500 focus-visible:border-red-500 focus-visible:ring-red-500/15 dark:border-red-500 dark:hover:border-red-500 dark:focus-visible:border-red-500",
    );
  const subtleIcon = (Icon: typeof UserRound) => (
    <Icon
      aria-hidden="true"
      className="pointer-events-none absolute left-3.5 top-1/2 z-10 size-[18px] -translate-y-1/2 text-slate-400 dark:text-slate-500"
    />
  );
  const field = (
    id: keyof CustomerFormValues,
    label: string,
    input: React.ReactNode,
    opts?: { required?: boolean; hint?: string },
  ) => (
    <div className="flex min-w-0 flex-col gap-1.5">
      <div className="flex min-w-0 items-baseline justify-between gap-3">
        <Label
          htmlFor={id}
          className="text-sm font-semibold text-[#0f2a3d] dark:text-slate-100"
        >
          {label}
        </Label>
        {opts?.required ? (
          <span aria-hidden="true" className="text-sm font-bold text-teal-700 dark:text-teal-400">
            *
          </span>
        ) : (
          <span className="text-xs text-slate-400 dark:text-slate-500">
            {p.optional}
          </span>
        )}
      </div>
      {input}
      {opts?.hint && !errors[id] ? (
        <p className="text-xs text-slate-500 dark:text-slate-400">{opts.hint}</p>
      ) : null}
      {errors[id] ? (
        <p role="alert" className="text-xs font-medium text-red-600 dark:text-red-400">
          {errors[id]?.message}
        </p>
      ) : null}
    </div>
  );
  const initials = (watchedName ?? "")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w.charAt(0).toUpperCase())
    .join("");

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="flex min-w-0 flex-col gap-4" noValidate>
      {error ? (
        <div
          role="alert"
          className="flex gap-2.5 rounded-2xl border border-red-200 bg-red-50 p-3.5 text-sm leading-relaxed text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300"
        >
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p className="min-w-0">{error}</p>
        </div>
      ) : null}

      {/* Compact identity header — initials avatar, no gradient hero. */}
      <div className="flex min-w-0 items-center gap-3.5">
        <span
          aria-hidden="true"
          className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-[#0f2a3d] text-lg font-bold tracking-wide text-white dark:bg-slate-100 dark:text-[#0f2a3d]"
        >
          {initials || <UserRound className="size-6" aria-hidden="true" />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-xl font-bold tracking-tight text-[#0f2a3d] dark:text-white">
            {customerId
              ? watchedName?.trim() || p.editCustomer
              : p.addCustomer}
          </p>
          <p className="mt-0.5 text-sm leading-relaxed text-slate-500 dark:text-slate-400">
            {p.formSubtitle}
          </p>
        </div>
      </div>

      <section className="min-w-0 rounded-3xl border border-slate-200 bg-white p-4 dark:border-white/10 dark:bg-slate-900 sm:p-5">
        <div className="flex min-w-0 flex-col gap-4">
          {field(
            "name",
            p.customerName,
            <span className="relative block min-w-0">
              {subtleIcon(UserRound)}
              <Input
                id="name"
                autoComplete="name"
                placeholder={p.namePlaceholder}
                aria-invalid={Boolean(errors.name)}
                aria-required="true"
                className={inputClass(Boolean(errors.name))}
                {...register("name")}
              />
            </span>,
            { required: true },
          )}
          {field(
            "phone",
            p.phone,
            <span className="relative block min-w-0">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute left-2.5 top-1/2 z-10 -translate-y-1/2 rounded-md bg-slate-100 px-1.5 py-0.5 text-xs font-semibold text-slate-600 dark:bg-slate-700 dark:text-slate-200"
              >
                +88
              </span>
              <Input
                id="phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                placeholder="01712345678"
                aria-invalid={Boolean(errors.phone)}
                className={cn(inputClass(Boolean(errors.phone)), "pl-[4.25rem]")}
                {...register("phone")}
              />
            </span>,
            { hint: p.phoneHint },
          )}
          {field(
            "address",
            p.address,
            <span className="relative block min-w-0">
              {subtleIcon(MapPin)}
              <Input
                id="address"
                autoComplete="street-address"
                placeholder={p.addressPlaceholder}
                aria-invalid={Boolean(errors.address)}
                className={inputClass(Boolean(errors.address))}
                {...register("address")}
              />
            </span>,
          )}

          <div className="flex min-w-0 flex-col gap-1.5">
            <Label
              htmlFor="customerType"
              className="text-sm font-semibold text-[#0f2a3d] dark:text-slate-100"
            >
              {p.customerType}
            </Label>
            <input type="hidden" id="customerType" {...register("customerType")} />
            <div
              role="radiogroup"
              aria-label={p.customerType}
              className="grid min-w-0 grid-cols-2 gap-3"
            >
              {(
                [
                  {
                    value: "regular",
                    label: p.typeRegular,
                    desc: p.typeRegularDesc,
                  },
                  {
                    value: "credit",
                    label: p.typeCredit,
                    desc: p.typeCreditDesc,
                  },
                ] as const
              ).map(({ value, label, desc }) => {
                const selected = watchedType === value;
                return (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    aria-pressed={selected}
                    onClick={() =>
                      setValue("customerType", value, {
                        shouldDirty: true,
                        shouldValidate: true,
                      })
                    }
                    className={cn(
                      "min-w-0 touch-manipulation rounded-2xl border p-3.5 text-left transition",
                      selected
                        ? "border-teal-700 bg-teal-50 ring-1 ring-teal-700 dark:border-teal-500 dark:bg-teal-500/10 dark:ring-teal-500"
                        : "border-slate-300 bg-white hover:border-slate-400 dark:border-white/15 dark:bg-white/5 dark:hover:border-white/30",
                    )}
                  >
                    <span className="flex min-w-0 items-start justify-between gap-2">
                      <span className="min-w-0 break-words text-[15px] font-bold leading-snug text-[#0f2a3d] dark:text-white">
                        {label}
                      </span>
                      <span
                        aria-hidden="true"
                        className={cn(
                          "mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border-2",
                          selected
                            ? "border-teal-700 dark:border-teal-400"
                            : "border-slate-300 dark:border-slate-500",
                        )}
                      >
                        {selected ? (
                          <span className="size-2.5 rounded-full bg-teal-700 dark:bg-teal-400" />
                        ) : null}
                      </span>
                    </span>
                    <span className="mt-1 block text-[13px] leading-relaxed text-slate-500 dark:text-slate-400">
                      {desc}
                    </span>
                  </button>
                );
              })}
            </div>
            {errors.customerType ? (
              <p role="alert" className="text-xs font-medium text-red-600 dark:text-red-400">
                {errors.customerType.message}
              </p>
            ) : null}
          </div>

          {field(
            "notes",
            p.notes,
            <span className="relative block min-w-0">
              <NotebookPen
                aria-hidden="true"
                className="pointer-events-none absolute left-3.5 top-3.5 z-10 size-[18px] text-slate-400 dark:text-slate-500"
              />
              <textarea
                id="notes"
                rows={2}
                placeholder={p.notesPlaceholder}
                aria-invalid={Boolean(errors.notes)}
                className={cn(
                  inputClass(Boolean(errors.notes)),
                  "h-auto min-h-12 w-full min-w-0 resize-y py-3",
                )}
                {...register("notes")}
              />
            </span>,
          )}
        </div>
      </section>

      {/* Sticky save bar: reachable without scrolling back down. */}
      <div className={cn(stickySaveBarClass, "flex items-center justify-end gap-3")}>
        <Button
          type="submit"
          disabled={isPending}
          className="h-12 w-full touch-manipulation rounded-xl bg-teal-700 text-[15px] font-bold text-white shadow-none transition hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 sm:w-auto sm:px-8"
        >
          {isPending ? (
            <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
          ) : null}
          {p.saveCustomer}
        </Button>
      </div>
    </form>
  );
}
