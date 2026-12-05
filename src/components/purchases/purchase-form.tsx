"use client";

import { useState, useTransition } from "react";
import { useFieldArray, Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CircleAlert, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ExpiryMonthYearField } from "@/components/inventory/expiry-month-year-field";
import { useLanguage } from "@/lib/i18n/language-context";
import {
  purchaseSchema,
  type PurchaseFormValues,
} from "@/lib/validation/purchases";
import { createPurchaseAction } from "@/lib/server/purchase-actions";
import type {
  BranchRow,
  MedicineRow,
  SupplierRow,
} from "@/lib/supabase/database.types";

/**
 * New purchase form (Phase 4). One supplier, one invoice number, and
 * as many items as needed — each item names a medicine, a batch, an
 * expiry date, a quantity and both prices. The purchase is created
 * as a DRAFT: no stock changes until it is confirmed on its own page.
 * Totals are computed by the database RPC, never here.
 *
 * The idempotency key is created once per form mount, so a
 * double-submit returns the same draft instead of a duplicate.
 */
export function PurchaseForm({
  suppliers,
  branches,
  medicines,
}: {
  suppliers: SupplierRow[];
  branches: BranchRow[];
  medicines: MedicineRow[];
}) {
  const { t } = useLanguage();
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [idempotencyKey] = useState(() => crypto.randomUUID());

  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<PurchaseFormValues>({
    resolver: zodResolver(purchaseSchema),
    defaultValues: {
      supplierId: "",
      branchId: branches.find((b) => b.is_default)?.id ?? branches[0]?.id ?? "",
      invoiceNo: "",
      items: [
        {
          medicineId: "",
          batchNo: "",
          expiryDate: "",
          quantity: 1,
          purchasePrice: 0,
          sellingPrice: 0,
        },
      ],
    },
  });

  const { fields, append, remove } = useFieldArray({
    control,
    name: "items",
  });

  const onSubmit = (values: PurchaseFormValues) => {
    setError(null);
    startTransition(async () => {
      const formData = new FormData();
      formData.set("supplierId", values.supplierId);
      formData.set("branchId", values.branchId);
      formData.set("invoiceNo", values.invoiceNo);
      formData.set("idempotencyKey", idempotencyKey);
      formData.set("items", JSON.stringify(values.items));
      const result = await createPurchaseAction(formData);
      if (!result.ok) setError(result.error);
      // On success the action redirects to the purchase page.
    });
  };

  const p = t.purchases;
  const inv = t.inventory;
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

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="flex flex-col gap-2">
          <Label htmlFor="supplierId">{p.supplier}</Label>
          <select
            id="supplierId"
            aria-invalid={Boolean(errors.supplierId)}
            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            {...register("supplierId")}
          >
            <option value="">—</option>
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          {errors.supplierId ? (
            <p role="alert" className="text-xs text-destructive">
              {errors.supplierId.message}
            </p>
          ) : null}
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="branchId">{inv.branch}</Label>
          <select
            id="branchId"
            aria-invalid={Boolean(errors.branchId)}
            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            {...register("branchId")}
          >
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
          {errors.branchId ? (
            <p role="alert" className="text-xs text-destructive">
              {errors.branchId.message}
            </p>
          ) : null}
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="invoiceNo">{p.invoiceNo}</Label>
          <Input
            id="invoiceNo"
            aria-invalid={Boolean(errors.invoiceNo)}
            {...register("invoiceNo")}
          />
          {errors.invoiceNo ? (
            <p role="alert" className="text-xs text-destructive">
              {errors.invoiceNo.message}
            </p>
          ) : null}
        </div>
      </div>

      <h3 className="mt-2 text-base font-semibold">{p.items}</h3>
      {errors.items && typeof errors.items.message === "string" ? (
        <p role="alert" className="text-xs text-destructive">
          {errors.items.message}
        </p>
      ) : null}
      <div className="flex flex-col gap-4">
        {fields.map((field, index) => (
          <div
            key={field.id}
            className="rounded-xl border border-brand-100 p-4 shadow-sm"
          >
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div className="flex flex-col gap-2">
                <Label htmlFor={`items.${index}.medicineId`}>{inv.medicine}</Label>
                <select
                  id={`items.${index}.medicineId`}
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  {...register(`items.${index}.medicineId`)}
                >
                  <option value="">—</option>
                  {medicines.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.brand_name}
                      {m.strength ? ` ${m.strength}` : ""}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor={`items.${index}.batchNo`}>{inv.batchNo}</Label>
                <Input
                  id={`items.${index}.batchNo`}
                  {...register(`items.${index}.batchNo`)}
                />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor={`items.${index}.expiryDate`}>{inv.expiryDate}</Label>
                <Controller
                  name={`items.${index}.expiryDate`}
                  control={control}
                  render={({ field: { value, onChange } }) => (
                    <ExpiryMonthYearField
                      id={`items.${index}.expiryDate`}
                      value={value}
                      onChange={onChange}
                      ariaInvalid={Boolean(
                        errors.items?.[index]?.expiryDate,
                      )}
                    />
                  )}
                />
                {errors.items?.[index]?.expiryDate ? (
                  <p role="alert" className="text-xs text-destructive">
                    {errors.items[index]?.expiryDate?.message}
                  </p>
                ) : null}
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor={`items.${index}.quantity`}>{inv.quantity}</Label>
                <Input
                  id={`items.${index}.quantity`}
                  type="number"
                  min="1"
                  step="1"
                  inputMode="numeric"
                  {...register(`items.${index}.quantity`)}
                />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor={`items.${index}.purchasePrice`}>{inv.purchasePrice}</Label>
                <Input
                  id={`items.${index}.purchasePrice`}
                  type="number"
                  min="0"
                  step="0.01"
                  inputMode="decimal"
                  {...register(`items.${index}.purchasePrice`)}
                />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor={`items.${index}.sellingPrice`}>{inv.sellingPrice}</Label>
                <Input
                  id={`items.${index}.sellingPrice`}
                  type="number"
                  min="0"
                  step="0.01"
                  inputMode="decimal"
                  {...register(`items.${index}.sellingPrice`)}
                />
              </div>
            </div>
            {fields.length > 1 ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="mt-3 text-destructive"
                onClick={() => remove(index)}
              >
                <Trash2 className="size-4" aria-hidden="true" /> {p.removeItem}
              </Button>
            ) : null}
          </div>
        ))}
      </div>
      <div>
        <Button
          type="button"
          variant="secondary"
          onClick={() =>
            append({
              medicineId: "",
              batchNo: "",
              expiryDate: "",
              quantity: 1,
              purchasePrice: 0,
              sellingPrice: 0,
            })
          }
        >
          <Plus className="size-4" aria-hidden="true" /> {p.addItem}
        </Button>
      </div>

      <Button type="submit" className="w-full sm:w-auto" disabled={isPending}>
        {isPending ? "…" : p.addPurchase}
      </Button>
    </form>
  );
}
