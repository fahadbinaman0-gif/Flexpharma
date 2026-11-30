"use client";

import { useMemo, useState, useTransition } from "react";
import { useFieldArray, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CircleAlert, Minus, Plus, Search, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatBDT } from "@/lib/money";
import {
  paymentMethodSchema,
  saleLineTotal,
  saleSchema,
  type SaleFormValues,
} from "@/lib/validation/sales";
import { createSaleAction } from "@/lib/server/sale-actions";
import type { BranchRow } from "@/lib/supabase/database.types";
import type { SellableMedicine } from "@/lib/server/sales";

const PAYMENT_METHODS = paymentMethodSchema.options;

const PAYMENT_LABELS: Record<(typeof PAYMENT_METHODS)[number], string> = {
  cash: "Cash",
  bkash: "bKash",
  nagad: "Nagad",
  card: "Card",
  other: "Other",
};

/**
 * POS screen (Phase 5). Search a medicine or scan/type its barcode,
 * add it to the cart, take full payment and complete the sale. The
 * prices shown are the FEFO batch prices for display only — the
 * database RPC re-derives every price and total at the sale, so the
 * browser never decides what is charged.
 *
 * The idempotency key is created once per screen mount, so a
 * double-tap on "Complete sale" returns the same sale instead of
 * selling twice.
 */
export function PosScreen({
  branches,
  sellable,
}: {
  branches: BranchRow[];
  sellable: SellableMedicine[];
}) {
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [idempotencyKey] = useState(() => crypto.randomUUID());
  const [query, setQuery] = useState("");

  const priceByMedicine = useMemo(() => {
    const map = new Map<string, SellableMedicine>();
    for (const entry of sellable) map.set(entry.medicine.id, entry);
    return map;
  }, [sellable]);

  const {
    register,
    control,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<SaleFormValues>({
    resolver: zodResolver(saleSchema),
    defaultValues: {
      branchId: branches.find((b) => b.is_default)?.id ?? branches[0]?.id ?? "",
      items: [],
      discount: 0,
      paymentMethod: "cash",
      paidAmount: 0,
      customerName: "",
      customerPhone: "",
    },
  });

  const { fields, append, remove, update } = useFieldArray({
    control,
    name: "items",
  });

  const watchedItems = useWatch({ control, name: "items" });
  // Stable reference: the `?? []` fallback would otherwise give the
  // totals useMemo a new array identity on every render.
  const items = useMemo(() => watchedItems ?? [], [watchedItems]);
  const discountRaw = useWatch({ control, name: "discount" });
  const discount = Number(discountRaw ?? 0);
  const paymentMethod = useWatch({ control, name: "paymentMethod" });

  const matches = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return sellable.slice(0, 8);
    return sellable
      .filter((entry) => {
        const m = entry.medicine;
        return (
          m.brand_name.toLowerCase().includes(term) ||
          (m.generic_name ?? "").toLowerCase().includes(term) ||
          (m.barcode ?? "").toLowerCase().includes(term)
        );
      })
      .slice(0, 8);
  }, [query, sellable]);

  const subtotal = useMemo(() => {
    let total = 0;
    for (const item of items) {
      const entry = priceByMedicine.get(item.medicineId);
      if (!entry) continue;
      total += saleLineTotal(Number(item.quantity), entry.unitPrice);
    }
    return Math.round(total * 100) / 100;
  }, [items, priceByMedicine]);
  const total = Math.max(0, Math.round((subtotal - discount) * 100) / 100);

  function addMedicine(entry: SellableMedicine) {
    const index = items.findIndex((i) => i.medicineId === entry.medicine.id);
    if (index >= 0) {
      const current = Number(items[index].quantity);
      if (current < entry.availableQty) {
        update(index, { medicineId: entry.medicine.id, quantity: current + 1 });
      }
      return;
    }
    append({ medicineId: entry.medicine.id, quantity: 1 });
    setQuery("");
  }

  function changeQty(index: number, delta: number) {
    const item = items[index];
    const entry = priceByMedicine.get(item.medicineId);
    if (!entry) return;
    const next = Number(item.quantity) + delta;
    if (next <= 0) {
      remove(index);
      return;
    }
    if (next > entry.availableQty) return;
    update(index, { medicineId: item.medicineId, quantity: next });
  }

  const onSubmit = (values: SaleFormValues) => {
    setError(null);
    startTransition(async () => {
      const formData = new FormData();
      formData.set("branchId", values.branchId);
      formData.set("items", JSON.stringify(values.items));
      formData.set("discount", String(values.discount));
      formData.set("paymentMethod", values.paymentMethod);
      formData.set("paidAmount", String(total));
      formData.set("customerName", values.customerName ?? "");
      formData.set("customerPhone", values.customerPhone ?? "");
      formData.set("idempotencyKey", idempotencyKey);
      const result = await createSaleAction(formData);
      if (!result.ok) setError(result.error);
    });
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="grid gap-4 lg:grid-cols-5">
      <div className="space-y-4 lg:col-span-3">
        <Card>
          <CardContent className="space-y-3 pt-6">
            <Label htmlFor="pos-search">Search medicine or barcode</Label>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="pos-search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Paracetamol, Amoxicillin, barcode…"
                className="pl-9"
                autoComplete="off"
              />
            </div>
            {matches.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No sellable medicine matches. Check the stock or add a batch first.
              </p>
            ) : (
              <ul className="divide-y">
                {matches.map((entry) => (
                  <li key={entry.medicine.id}>
                    <button
                      type="button"
                      onClick={() => addMedicine(entry)}
                      className="flex w-full items-center justify-between gap-2 py-2 text-left hover:bg-muted/50"
                    >
                      <span>
                        <span className="block text-sm font-medium">
                          {entry.medicine.brand_name}
                          {entry.medicine.strength ? ` ${entry.medicine.strength}` : ""}
                          {entry.medicine.dosage_form ? ` · ${entry.medicine.dosage_form}` : ""}
                        </span>
                        <span className="block text-xs text-muted-foreground">
                          {entry.availableQty} in stock
                        </span>
                      </span>
                      <span className="text-sm font-medium">{formatBDT(entry.unitPrice)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            <h2 className="mb-3 text-sm font-medium">Cart</h2>
            {fields.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                The cart is empty. Search above and tap a medicine to add it.
              </p>
            ) : (
              <ul className="divide-y">
                {fields.map((field, index) => {
                  const entry = priceByMedicine.get(field.medicineId);
                  if (!entry) return null;
                  const item = items[index];
                  return (
                    <li key={field.id} className="flex items-center gap-2 py-2">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">
                          {entry.medicine.brand_name}
                          {entry.medicine.strength ? ` ${entry.medicine.strength}` : ""}
                        </span>
                        <span className="block text-xs text-muted-foreground">
                          {formatBDT(entry.unitPrice)} each · {entry.availableQty} in stock
                        </span>
                      </span>
                      <span className="flex items-center gap-1">
                        <Button
                          type="button"
                          variant="secondary"
                          size="icon"
                          aria-label="Decrease quantity"
                          onClick={() => changeQty(index, -1)}
                        >
                          <Minus className="h-4 w-4" />
                        </Button>
                        <span className="w-8 text-center text-sm font-medium">
                          {item?.quantity ?? 1}
                        </span>
                        <Button
                          type="button"
                          variant="secondary"
                          size="icon"
                          aria-label="Increase quantity"
                          onClick={() => changeQty(index, 1)}
                        >
                          <Plus className="h-4 w-4" />
                        </Button>
                      </span>
                      <span className="w-20 text-right text-sm font-medium">
                        {formatBDT(saleLineTotal(Number(item?.quantity ?? 1), entry.unitPrice))}
                      </span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label="Remove from cart"
                        onClick={() => remove(index)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </li>
                  );
                })}
              </ul>
            )}
            {errors.items ? (
              <p className="mt-2 text-sm text-destructive">{errors.items.message}</p>
            ) : null}
          </CardContent>
        </Card>
      </div>

      <div className="space-y-4 lg:col-span-2">
        <Card>
          <CardContent className="space-y-4 pt-6">
            <div>
              <Label htmlFor="pos-branch">Branch</Label>
              <select
                id="pos-branch"
                {...register("branchId")}
                className="mt-1 w-full rounded-md border bg-background px-3 py-2 text-sm"
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <Label htmlFor="pos-discount">Discount (৳)</Label>
              <Input
                id="pos-discount"
                type="number"
                min="0"
                step="0.01"
                {...register("discount")}
              />
              {errors.discount ? (
                <p className="mt-1 text-sm text-destructive">{errors.discount.message}</p>
              ) : null}
            </div>

            <div>
              <Label>Payment method</Label>
              <div className="mt-1 grid grid-cols-3 gap-2">
                {PAYMENT_METHODS.map((method) => (
                  <button
                    key={method}
                    type="button"
                    onClick={() => setValue("paymentMethod", method)}
                    className={
                      paymentMethod === method
                        ? "rounded-md border border-brand-700 bg-brand-700 px-2 py-2 text-sm font-medium text-white"
                        : "rounded-md border px-2 py-2 text-sm hover:bg-muted/50"
                    }
                  >
                    {PAYMENT_LABELS[method]}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label htmlFor="pos-customer-name">Customer name (optional)</Label>
                <Input id="pos-customer-name" {...register("customerName")} autoComplete="off" />
              </div>
              <div>
                <Label htmlFor="pos-customer-phone">Customer phone (optional)</Label>
                <Input id="pos-customer-phone" {...register("customerPhone")} autoComplete="off" />
              </div>
            </div>

            <dl className="space-y-1 border-t pt-3 text-sm">
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Subtotal</dt>
                <dd className="font-medium">{formatBDT(subtotal)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Discount</dt>
                <dd className="font-medium">− {formatBDT(discount)}</dd>
              </div>
              <div className="flex justify-between text-base font-bold">
                <dt>Total to pay</dt>
                <dd>{formatBDT(total)}</dd>
              </div>
            </dl>

            {error ? (
              <p className="flex items-start gap-2 text-sm text-destructive">
                <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />
                {error}
              </p>
            ) : null}

            <Button
              type="submit"
              className="w-full"
              disabled={isPending || fields.length === 0 || total <= 0}
            >
              {isPending ? "Completing sale…" : `Complete sale · ${formatBDT(total)}`}
            </Button>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Full payment is taken at the counter. The sale, stock deduction
              and payment are recorded together — a failed sale changes nothing.
            </p>
          </CardContent>
        </Card>
      </div>
    </form>
  );
}
