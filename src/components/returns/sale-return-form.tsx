"use client";

import { useMemo, useState, useTransition } from "react";
import { CircleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { stickySaveBarClass } from "@/components/ui/sticky-save-bar";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/lib/i18n/language-context";
import { medicineDisplayName } from "@/lib/search";
import { formatBDT } from "@/lib/money";
import type { SaleItemWithMedicine } from "@/lib/server/sales";
import {
  saleReturnSchema,
  type ReturnConditionValue,
} from "@/lib/validation/returns";
import { createSaleReturnAction } from "@/lib/server/return-actions";
import { PremiumSelect } from "@/components/ui/premium-select";

/**
 * Sale return form (Phase 14) — anyone who can sell (Owner /
 * Manager / Staff) can take items back. Each line shows how many
 * were sold, how many were already returned, and how many are left
 * to return. Good-condition items go back to stock; damaged items
 * never re-enter sellable stock. The refund is the returned
 * quantity times the price the customer paid, refunded by the
 * sale's own payment method — the amount is computed in the
 * database, the total shown here is display only.
 */
export function SaleReturnForm({
  saleId,
  items,
}: {
  saleId: string;
  items: SaleItemWithMedicine[];
}) {
  const { t } = useLanguage();
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [quantities, setQuantities] = useState<Record<string, string>>({});
  const [condition, setCondition] =
    useState<ReturnConditionValue>("good");
  // One idempotency key per mount, like the POS and purchase forms —
  // a retried submit returns the original return instead of
  // returning twice.
  const [idempotencyKey] = useState(() => crypto.randomUUID());

  const p = t.returns;
  const returnable = items.filter(
    (item) => item.quantity - (item.quantity_returned ?? 0) > 0,
  );

  const chosen = useMemo(
    () =>
      returnable
        .map((item) => ({
          saleItemId: item.id,
          quantity: Number(quantities[item.id] ?? 0),
        }))
        .filter((line) => Number.isInteger(line.quantity) && line.quantity > 0),
    [returnable, quantities],
  );

  const refundTotal = useMemo(() => {
    let total = 0;
    for (const line of chosen) {
      const item = returnable.find((i) => i.id === line.saleItemId);
      if (item) total += line.quantity * Number(item.unit_price);
    }
    return Math.round(total * 100) / 100;
  }, [chosen, returnable]);

  const onSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    const parsed = saleReturnSchema.safeParse({
      saleId,
      items: chosen,
      condition,
    });
    if (!parsed.success) {
      setError(p.returnError);
      return;
    }
    startTransition(async () => {
      const formData = new FormData();
      formData.set("saleId", saleId);
      formData.set("items", JSON.stringify(chosen));
      formData.set("condition", condition);
      formData.set("idempotencyKey", idempotencyKey);
      const result = await createSaleReturnAction(formData);
      if (!result.ok) setError(result.error);
      // On success the action redirects to the sale page.
    });
  };

  if (returnable.length === 0) return null;

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
      {error ? (
        <div
          role="alert"
          className="flex gap-2.5 rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-sm leading-relaxed text-destructive"
        >
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p>{error}</p>
        </div>
      ) : null}

      {/* Phone rows: name + bought/returned left, qty input right */}
      <div className="divide-y rounded-xl border md:hidden">
        {returnable.map((item) => {
          const remaining = item.quantity - (item.quantity_returned ?? 0);
          return (
            <div
              key={item.id}
              className="flex min-w-0 items-center gap-3 px-3.5 py-3"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">
                  {medicineDisplayName(
                    item.medicines.brand_name,
                    item.medicines.strength,
                  )}
                </p>
                <p className="mt-0.5 truncate text-xs text-muted-foreground">
                  {p.batch} {item.batch_no} · {p.sold} {item.quantity} ·{" "}
                  {p.returned} {item.quantity_returned ?? 0}
                </p>
              </div>
              <Input
                type="number"
                min={0}
                max={remaining}
                step={1}
                inputMode="numeric"
                aria-label={`${p.returnQty} — ${item.medicines.brand_name}`}
                className="h-11 w-20 shrink-0 text-center text-base font-semibold"
                value={quantities[item.id] ?? ""}
                onChange={(event) =>
                  setQuantities((prev) => ({
                    ...prev,
                    [item.id]: event.target.value,
                  }))
                }
              />
            </div>
          );
        })}
      </div>
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b text-muted-foreground">
              <th scope="col" className="px-4 py-3 font-medium">
                {p.item}
              </th>
              <th scope="col" className="px-4 py-3 text-right font-medium">
                {p.sold}
              </th>
              <th scope="col" className="px-4 py-3 text-right font-medium">
                {p.returned}
              </th>
              <th scope="col" className="px-4 py-3 text-right font-medium">
                {p.returnQty}
              </th>
            </tr>
          </thead>
          <tbody>
            {returnable.map((item) => {
              const remaining =
                item.quantity - (item.quantity_returned ?? 0);
              return (
                <tr key={item.id} className="border-b last:border-0">
                  <td className="px-4 py-3">
                    <span className="font-medium">
                      {medicineDisplayName(
                        item.medicines.brand_name,
                        item.medicines.strength,
                      )}
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {p.batch} {item.batch_no}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">{item.quantity}</td>
                  <td className="px-4 py-3 text-right">
                    {item.quantity_returned ?? 0}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Input
                      type="number"
                      min={0}
                      max={remaining}
                      step={1}
                      inputMode="numeric"
                      aria-label={`${p.returnQty} — ${item.medicines.brand_name}`}
                      className="ml-auto w-20 text-right"
                      value={quantities[item.id] ?? ""}
                      onChange={(event) =>
                        setQuantities((prev) => ({
                          ...prev,
                          [item.id]: event.target.value,
                        }))
                      }
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="return-condition">{p.condition}</Label>
        <PremiumSelect
          id="return-condition"
          value={condition}
          onChange={(event) =>
            setCondition(event.target.value as ReturnConditionValue)
          }
          className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm sm:w-auto"
        >
          <option value="good">{p.conditions.good}</option>
          <option value="damaged">{p.conditions.damaged}</option>
        </PremiumSelect>
        <p className="text-xs leading-relaxed text-muted-foreground">
          {condition === "good" ? p.goodHint : p.damagedHint}
        </p>
      </div>

      <div className={cn(stickySaveBarClass, "flex flex-wrap items-center gap-3")}>
        <Button
          type="submit"
          className="h-11 flex-1 sm:flex-none"
          disabled={isPending || chosen.length === 0}
        >
          {isPending ? p.returning : p.returnItems}
        </Button>
        <p className="text-sm text-muted-foreground">
          {p.refund}: {formatBDT(refundTotal)}
        </p>
      </div>
    </form>
  );
}
