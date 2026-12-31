"use client";

import { useState, useTransition } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  CircleAlert,
  LoaderCircle,
  MapPin,
  NotebookPen,
  Phone,
  Save,
  UserRound,
  Wallet,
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
 * Premium boxes (owner, 2026-12-30): identity hero, icon-tile inputs,
 * segmented customer type. A due balance is never typed here: it is
 * calculated from sales minus payments.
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
  const watchedPhone = useWatch({ control, name: "phone" });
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
  const inputClass =
    "h-12 rounded-2xl border-slate-200 bg-white pl-12 pr-3.5 text-[15px] font-medium shadow-[0_10px_24px_-18px_rgb(10_43_67/0.5),inset_0_1px_0_rgb(255_255_255/0.9)] outline-none transition placeholder:font-normal placeholder:text-slate-400 hover:border-teal-300 focus-visible:border-teal-500 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-teal-500/15 dark:border-white/10 dark:bg-white/5 dark:text-white dark:shadow-none dark:placeholder:text-slate-500 dark:hover:border-teal-500/50";
  const iconTile = (tone: string, Icon: typeof Phone) => (
    <span
      aria-hidden="true"
      className={`pointer-events-none absolute left-2 top-1/2 z-10 flex size-8 -translate-y-1/2 items-center justify-center rounded-xl bg-gradient-to-br text-white shadow-[0_8px_16px_-8px_rgb(10_43_67/0.7),inset_0_1px_0_rgb(255_255_255/0.35)] ${tone}`}
    >
      <Icon className="size-4" />
    </span>
  );
  const boxed = (tone: string, Icon: typeof Phone, input: React.ReactNode) => (
    <span className="relative block min-w-0">
      {iconTile(tone, Icon)}
      {input}
    </span>
  );
  const field = (
    id: keyof CustomerFormValues,
    label: string,
    input: React.ReactNode,
  ) => (
    <div className="flex min-w-0 flex-col gap-1.5">
      <Label htmlFor={id} className="text-sm font-semibold text-slate-700 dark:text-slate-200">
        {label}
      </Label>
      {input}
      {errors[id] ? (
        <p role="alert" className="text-xs font-medium text-destructive">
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
          className="flex gap-2.5 rounded-2xl border border-destructive/30 bg-destructive/10 p-3.5 text-sm leading-relaxed text-destructive"
        >
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p className="min-w-0">{error}</p>
        </div>
      ) : null}

      {/* Customer identity hero */}
      <section className="relative min-w-0 overflow-hidden rounded-[1.75rem] bg-gradient-to-br from-[#0a2b43] via-[#0d3d56] to-teal-600 p-5 text-white shadow-[0_20px_44px_-18px_rgb(10_43_67/0.65)]">
        <span aria-hidden="true" className="pointer-events-none absolute -right-8 -top-10 size-36 rounded-full bg-white/10 blur-2xl" />
        <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-px bg-white/40" />
        <span aria-hidden="true" className="pointer-events-none absolute -bottom-12 -left-8 size-32 rounded-full bg-teal-300/20 blur-2xl" />
        <div className="relative flex min-w-0 items-center gap-4">
          <span className="flex size-16 shrink-0 items-center justify-center rounded-2xl bg-white/15 text-xl font-bold tracking-wide ring-1 ring-inset ring-white/30 backdrop-blur">
            {initials || <UserRound className="size-7" aria-hidden="true" />}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-lg font-bold tracking-tight">
              {watchedName?.trim() || p.customerName}
            </p>
            {watchedPhone ? (
              <p className="mt-0.5 flex min-w-0 items-center gap-1 text-sm text-white/75">
                <Phone className="size-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">{watchedPhone}</span>
              </p>
            ) : null}
            <span className="mt-2.5 inline-flex max-w-full items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-bold text-[#0a2b43] shadow-[0_10px_20px_-10px_rgb(0_0_0/0.55)]">
              {watchedType === "credit" ? (
                <Wallet className="size-3.5 shrink-0" aria-hidden="true" />
              ) : (
                <UserRound className="size-3.5 shrink-0" aria-hidden="true" />
              )}
              <span className="truncate">
                {watchedType === "credit" ? p.typeCredit : p.typeRegular}
              </span>
            </span>
          </div>
        </div>
      </section>

      <section className="min-w-0 rounded-[1.5rem] border border-slate-200/80 bg-gradient-to-b from-white to-slate-50/70 p-4 shadow-[0_16px_36px_-20px_rgb(10_43_67/0.35)] dark:border-white/10 dark:from-slate-900 dark:to-slate-950 dark:shadow-none sm:p-5">
        <div className="flex min-w-0 flex-col gap-4">
          {field(
            "name",
            p.customerName,
            boxed(
              "from-teal-600 to-emerald-500",
              UserRound,
              <Input id="name" autoComplete="name" aria-invalid={Boolean(errors.name)} className={inputClass} {...register("name")} />,
            ),
          )}
          {field(
            "phone",
            p.phone,
            boxed(
              "from-violet-600 to-purple-500",
              Phone,
              <Input id="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="01712345678" className={inputClass} {...register("phone")} />,
            ),
          )}
          {field(
            "address",
            p.address,
            boxed(
              "from-amber-500 to-orange-500",
              MapPin,
              <Input id="address" autoComplete="street-address" className={inputClass} {...register("address")} />,
            ),
          )}

          <div className="flex min-w-0 flex-col gap-1.5">
            <Label htmlFor="customerType" className="text-sm font-semibold text-slate-700 dark:text-slate-200">
              {p.customerType}
            </Label>
            <input type="hidden" id="customerType" {...register("customerType")} />
            <div
              role="group"
              aria-label={p.customerType}
              className="grid grid-cols-2 gap-1 rounded-2xl border border-slate-200 bg-slate-100/80 p-1 dark:border-white/10 dark:bg-white/5"
            >
              {(
                [
                  { value: "regular", label: p.typeRegular, Icon: UserRound },
                  { value: "credit", label: p.typeCredit, Icon: Wallet },
                ] as const
              ).map(({ value, label, Icon }) => {
                const selected = watchedType === value;
                return (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={selected}
                    onClick={() =>
                      setValue("customerType", value, { shouldDirty: true, shouldValidate: true })
                    }
                    className={cn(
                      "flex h-11 min-w-0 touch-manipulation items-center justify-center gap-1.5 rounded-xl px-2 text-sm font-semibold transition",
                      selected
                        ? "bg-gradient-to-br from-[#0d3d56] to-teal-600 text-white shadow-[0_10px_20px_-10px_rgb(10_43_67/0.7)]"
                        : "text-slate-600 hover:bg-white/70 dark:text-slate-300 dark:hover:bg-white/10",
                    )}
                  >
                    <Icon className="size-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">{label}</span>
                  </button>
                );
              })}
            </div>
            <p className="rounded-xl bg-teal-50 px-3 py-2 text-xs leading-relaxed text-teal-900/80 dark:bg-teal-500/10 dark:text-teal-100/80">
              {p.typeHint}
            </p>
            {errors.customerType ? (
              <p role="alert" className="text-xs font-medium text-destructive">
                {errors.customerType.message}
              </p>
            ) : null}
          </div>

          {field(
            "notes",
            p.notes,
            <span className="relative block min-w-0">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute left-2 top-2 z-10 flex size-8 items-center justify-center rounded-xl bg-gradient-to-br from-sky-600 to-blue-500 text-white shadow-[0_8px_16px_-8px_rgb(10_43_67/0.7),inset_0_1px_0_rgb(255_255_255/0.35)]"
              >
                <NotebookPen className="size-4" />
              </span>
              <textarea
                id="notes"
                rows={2}
                className={cn(inputClass, "h-auto min-h-12 w-full min-w-0 resize-y py-3")}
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
          className="h-12 w-full touch-manipulation rounded-xl bg-gradient-to-br from-[#0d3d56] to-teal-600 text-[15px] font-bold text-white shadow-[0_14px_28px_-12px_rgb(10_43_67/0.8)] transition hover:from-[#0a2b43] hover:to-teal-700 sm:w-auto sm:px-8"
        >
          {isPending ? (
            <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
          ) : (
            <Save className="size-4" aria-hidden="true" />
          )}
          {p.saveCustomer}
        </Button>
      </div>
    </form>
  );
}
