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
  expenseCategorySchema,
  expenseSchema,
  type ExpenseFormValues,
} from "@/lib/validation/expenses";
import { createExpenseAction } from "@/lib/server/expense-actions";
import type { BranchRow } from "@/lib/supabase/database.types";
import { PremiumSelect } from "@/components/ui/premium-select";

/**
 * Expense form (Phase 6) — add a business expense.
 * Expenses are append-only: there is no edit or delete form.
 * The amount is validated as a positive number with at most 2
 * fraction digits; the server and database re-check it.
 */
export function ExpenseForm({
  branches,
  defaultDate,
}: {
  branches: BranchRow[];
  defaultDate: string;
}) {
  const { t } = useLanguage();
  const [error, setError] = useState<string | null>(null);
  const [paymentMethod, setPaymentMethod] = useState("cash");
  const [isPending, startTransition] = useTransition();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ExpenseFormValues>({
    resolver: zodResolver(expenseSchema),
    defaultValues: {
      branchId:
        branches.find((b) => b.is_default)?.id ?? branches[0]?.id ?? "",
      category: "other",
      amount: 0,
      expenseDate: defaultDate,
      note: "",
    },
  });

  const onSubmit = (values: ExpenseFormValues) => {
    setError(null);
    startTransition(async () => {
      const formData = new FormData();
      formData.set("branchId", values.branchId);
      formData.set("category", values.category);
      formData.set("amount", String(values.amount));
      formData.set("expenseDate", values.expenseDate);
      formData.set("note", values.note ?? "");
      formData.set("paymentMethod", paymentMethod);
      const result = await createExpenseAction(formData);
      if (!result.ok) setError(result.error);
      // On success the action redirects.
    });
  };

  const field = (
    id: keyof ExpenseFormValues,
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

  const p = t.expenses;
  const categories = expenseCategorySchema.options;
  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      className="flex flex-col gap-4"
      noValidate
    >
      {error ? (
        <div
          role="alert"
          className="flex gap-2.5 rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-sm leading-relaxed text-destructive"
        >
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p>{error}</p>
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        {field(
          "branchId",
          p.branch,
          <PremiumSelect
            id="branchId"
            aria-invalid={Boolean(errors.branchId)}
            className="flex h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-base sm:text-sm"
            {...register("branchId")}
          >
            {branches.map((branch) => (
              <option key={branch.id} value={branch.id}>
                {branch.name}
              </option>
            ))}
          </PremiumSelect>,
        )}
        {field(
          "category",
          p.category,
          <PremiumSelect
            id="category"
            aria-invalid={Boolean(errors.category)}
            className="flex h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-base sm:text-sm"
            {...register("category")}
          >
            {categories.map((category) => (
              <option key={category} value={category}>
                {p.categories[category]}
              </option>
            ))}
          </PremiumSelect>,
        )}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {field(
          "amount",
          p.amount,
          <Input
            id="amount"
            className="h-11 text-base sm:text-sm"
            type="number"
            inputMode="decimal"
            min="0"
            step="0.01"
            placeholder="500"
            aria-invalid={Boolean(errors.amount)}
            {...register("amount")}
          />,
        )}
        {field(
          "expenseDate",
          p.date,
          <Input
            id="expenseDate"
            className="h-11 text-base sm:text-sm"
            type="date"
            aria-invalid={Boolean(errors.expenseDate)}
            {...register("expenseDate")}
          />,
        )}
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="paymentMethod">{p.paymentMethod}</Label>
        <PremiumSelect
          id="paymentMethod"
          className="flex h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-base sm:text-sm"
          value={paymentMethod}
          onChange={(e) => setPaymentMethod(e.target.value)}
        >
          {(
            Object.keys(p.paymentMethods) as (keyof typeof p.paymentMethods)[]
          ).map((method) => (
            <option key={method} value={method}>
              {p.paymentMethods[method]}
            </option>
          ))}
        </PremiumSelect>
      </div>
      {field(
        "note",
        p.note,
        <Input
          id="note"
            className="h-11 text-base sm:text-sm"
          placeholder={p.notePlaceholder}
          aria-invalid={Boolean(errors.note)}
          {...register("note")}
        />,
      )}
      <div>
        <Button type="submit" className="h-11 w-full sm:w-auto" disabled={isPending}>
          {isPending ? p.saving : p.saveExpense}
        </Button>
      </div>
    </form>
  );
}
