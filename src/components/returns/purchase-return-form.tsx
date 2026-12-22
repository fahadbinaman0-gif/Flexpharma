"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { CircleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useLanguage } from "@/lib/i18n/language-context";
import { formatBDT } from "@/lib/money";
import { purchaseReturnSchema } from "@/lib/validation/returns";
import {
  createPurchaseReturnAction,
  previewPurchaseRefundAction,
} from "@/lib/server/return-actions";

/**
 * One returnable purchase line — deliberately narrow (Feature 8):
 * the form never receives a purchase price, so no per-unit cost
 * can reach the browser. The refund total for the picked
 * quantities comes from previewPurchaseRefundAction instead, as
 * one aggregate number.
 */
export type PurchaseReturnLine = {
  id: string;
  medicine_id: string;
  batch_no: string;
  quantity: number;
  quantity_returned: number | null;
};

/**
 * Purchase return form (Phase 14) — Owner / Manager only. Each line
 * shows how many were bought, how many were already returned, and
 * how many are left to return. The stock leaves through the ledger
 * and what is owed to the supplier falls by the refund amount. A
 * line can never be returned more than the batch still holds — some
 * of it may have been sold since the purchase.
 */
export function PurchaseReturnForm({
  purchaseId,
  items,
  medicineNames,
}: {
  purchaseId: string;
  items: PurchaseReturnLine[];
  medicineNames: Map<string, string>;
}) {
  const { t } = useLanguage();
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [quantities, setQuantities] = useState<Record<string, string>>({});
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
          purchaseItemId: item.id,
          quantity: Number(quantities[item.id] ?? 0),
        }))
        .filter((line) => Number.isInteger(line.quantity) && line.quantity > 0),
    [returnable, quantities],
  );

  // Refund preview (Feature 8): the total for the picked
  // quantities, computed on the server from the recorded purchase
  // prices — the per-line prices never reach this form. Nothing
  // picked means no refund (৳0); a failed preview shows "—" and
  // the return still records with the server-computed refund.
  const [refundTotal, setRefundTotal] = useState<number | null>(null);
  useEffect(() => {
    if (chosen.length === 0) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      startTransition(async () => {
        const formData = new FormData();
        formData.set("purchaseId", purchaseId);
        formData.set("items", JSON.stringify(chosen));
        const result = await previewPurchaseRefundAction(formData);
        if (cancelled) return;
        setRefundTotal(result.ok ? (result.refundTotal ?? null) : null);
      });
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [chosen, purchaseId]);
  // Nothing picked: the refund is 0 without asking the server.
  const displayRefund = chosen.length === 0 ? 0 : refundTotal;

  const onSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    const parsed = purchaseReturnSchema.safeParse({
      purchaseId,
      items: chosen,
    });
    if (!parsed.success) {
      setError(p.returnError);
      return;
    }
    startTransition(async () => {
      const formData = new FormData();
      formData.set("purchaseId", purchaseId);
      formData.set("items", JSON.stringify(chosen));
      formData.set("idempotencyKey", idempotencyKey);
      const result = await createPurchaseReturnAction(formData);
      if (!result.ok) setError(result.error);
      // On success the action redirects to the purchase page.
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
                  {medicineNames.get(item.medicine_id) ?? item.medicine_id}
                </p>
                <p className="mt-0.5 truncate text-xs text-muted-foreground">
                  {p.batch} {item.batch_no} · {p.bought} {item.quantity} ·{" "}
                  {p.returned} {item.quantity_returned ?? 0}
                </p>
              </div>
              <Input
                type="number"
                min={0}
                max={remaining}
                step={1}
                inputMode="numeric"
                aria-label={`${p.returnQty} — ${medicineNames.get(item.medicine_id) ?? item.medicine_id}`}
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
                {p.bought}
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
                      {medicineNames.get(item.medicine_id) ?? item.medicine_id}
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
                      aria-label={`${p.returnQty} — ${medicineNames.get(item.medicine_id) ?? item.medicine_id}`}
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

      <div className="sticky bottom-3 z-20 flex flex-wrap items-center gap-3 rounded-2xl border bg-background/95 p-3 shadow-lg backdrop-blur supports-[backdrop-filter]:bg-background/85 [margin-bottom:env(safe-area-inset-bottom)]">
        <Button
          type="submit"
          className="h-11 flex-1 sm:flex-none"
          disabled={isPending || chosen.length === 0}
        >
          {isPending ? p.returning : p.returnItems}
        </Button>
        <p className="text-sm text-muted-foreground">
          {p.refund}:{" "}
          {displayRefund === null ? "—" : formatBDT(displayRefund)}
        </p>
      </div>
    </form>
  );
}
