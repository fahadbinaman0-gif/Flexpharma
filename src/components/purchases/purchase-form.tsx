"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useFieldArray, Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CircleAlert, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { stickySaveBarClass } from "@/components/ui/sticky-save-bar";
import { cn } from "@/lib/utils";
import { ExpiryMonthYearField } from "@/components/inventory/expiry-month-year-field";
import { useLanguage } from "@/lib/i18n/language-context";
import { medicineDisplayName } from "@/lib/search";
import { formatBDT } from "@/lib/money";
import {
  compareInvoiceTotal,
  purchaseLinesTotalPaisa,
  type InvoiceTotalComparison,
} from "@/lib/purchase-invoice-check";
import {
  purchaseSchema,
  type PurchaseFormValues,
  type RestockDraftItem,
} from "@/lib/validation/purchases";
import { createPurchaseAction } from "@/lib/server/purchase-actions";
import {
  entryPriceToPiece,
  piecePriceToEntry,
  piecesPerStrip,
} from "@/lib/strip-pricing";
import type {
  BranchRow,
  MedicineRow,
  SupplierRow,
} from "@/lib/supabase/database.types";
import { PremiumSelect } from "@/components/ui/premium-select";

/**
 * New purchase form (Phase 4). One supplier, one invoice number, and
 * as many items as needed — each item names a medicine, a batch, an
 * expiry date, a quantity and both prices. The purchase is created
 * as a DRAFT: no stock changes until it is confirmed on its own page.
 * Totals are computed by the database RPC, never here.
 *
 * Receive check: the form also records the total printed on the
 * supplier's invoice and compares it live against the sum of the
 * lines. A difference of more than ৳1.00 warns — it never blocks
 * saving: the owner confirms the mismatch on this form, and the
 * invoice total stays on the purchase so the detail page can show
 * it later. (No invoice-date field: the repo bans native date
 * inputs in this form — the native picker garbles dates, verified
 * live 2026-12-03 — and the approved month/year picker is
 * expiry-specific, future years only. The purchase's recorded date
 * already answers when it was received.)
 *
 * The idempotency key is created once per form mount, so a
 * double-submit returns the same draft instead of a duplicate.
 *
 * `initialSupplierId` / `initialItems` pre-fill the form from the
 * restock planner. Batch number and expiry date are never pre-filled
 * — the owner fills those in when the goods arrive.
 */
export function PurchaseForm({
  suppliers,
  branches,
  medicines,
  initialSupplierId,
  initialItems,
}: {
  suppliers: SupplierRow[];
  branches: BranchRow[];
  medicines: MedicineRow[];
  initialSupplierId?: string;
  initialItems?: RestockDraftItem[];
}) {
  const { t, locale } = useLanguage();
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [idempotencyKey] = useState(() => crypto.randomUUID());
  /**
   * The mismatch the owner is being asked to confirm, captured at the
   * moment they tried to save. Saving anyway is only ever offered
   * for that exact difference: the Save-anyway handler re-checks the
   * live values first, so editing the lines afterwards asks again
   * instead of silently reusing an old confirmation.
   */
  const [mismatch, setMismatch] = useState<InvoiceTotalComparison | null>(
    null,
  );
  const mismatchRef = useRef<HTMLDivElement>(null);
  // Strip entry (owner 2026-12-20): item prices typed per strip
  // when the medicine's pieces-per-strip is known; converted to
  // per-piece for totals and storage.
  const piecesFor = (medicineId: string) =>
    piecesPerStrip(medicines.find((m) => m.id === medicineId)?.pack_size);

  // The sticky bar lets the owner submit from anywhere in a long
  // item list, so bring the mismatch panel to them when it appears.
  useEffect(() => {
    if (mismatch) {
      mismatchRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    }
  }, [mismatch]);

  const {
    register,
    control,
    getValues,
    handleSubmit,
    formState: { errors },
  } = useForm<PurchaseFormValues>({
    resolver: zodResolver(purchaseSchema),
    defaultValues: {
      supplierId: initialSupplierId ?? "",
      branchId: branches.find((b) => b.is_default)?.id ?? branches[0]?.id ?? "",
      invoiceNo: "",
      invoiceTotal: "",
      items:
        initialItems && initialItems.length > 0
          ? initialItems.map((item) => ({
              medicineId: item.medicineId,
              batchNo: "",
              expiryDate: "",
              quantity: item.quantity,
              purchasePrice: piecePriceToEntry(
                item.purchasePrice,
                piecesFor(item.medicineId),
              ),
              sellingPrice: piecePriceToEntry(
                item.sellingPrice,
                piecesFor(item.medicineId),
              ),
            }))
          : [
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

  // Live receive check, so the owner sees the mismatch while typing
  // — not only when the save is refused. Watched values are raw
  // input strings, so they are coerced defensively; anything
  // unparseable counts as 0 here (the schema still validates on
  // submit). useWatch (not useForm's watch()) keeps the React
  // Compiler happy — watch() returns a function it cannot memoize.
  const watchedItems = useWatch({ control, name: "items" });
  const watchedInvoiceTotal = useWatch({ control, name: "invoiceTotal" });
  const liveComparison = compareInvoiceTotal(
    purchaseLinesTotalPaisa(
      (watchedItems ?? []).map((item) => ({
        quantity: Number(item.quantity) || 0,
        purchasePrice: entryPriceToPiece(Number(item.purchasePrice) || 0, piecesFor(item.medicineId)),
      })),
    ),
    typeof watchedInvoiceTotal === "string"
      ? watchedInvoiceTotal.trim() === ""
        ? null
        : Number(watchedInvoiceTotal)
      : typeof watchedInvoiceTotal === "number"
        ? watchedInvoiceTotal
        : null,
  );

  const onSubmit = (values: PurchaseFormValues) => {
    // Receive check: the lines must add up to the invoice total.
    // A mismatch only warns — it never blocks. The owner sees the
    // expected vs entered total and the difference, and saving
    // anyway is the acknowledgement.
    const comparison = compareInvoiceTotal(
      purchaseLinesTotalPaisa(
        values.items.map((item) => ({
          quantity: Number(item.quantity) || 0,
          purchasePrice: entryPriceToPiece(Number(item.purchasePrice) || 0, piecesFor(item.medicineId)),
        })),
      ),
      values.invoiceTotal == null || values.invoiceTotal === ""
        ? null
        : Number(values.invoiceTotal),
    );
    if (comparison.mismatch) {
      setMismatch(comparison);
      return;
    }
    doSubmit(values);
  };

  /**
   * "Save anyway" for a shown mismatch. Re-checks the live values
   * first: if the lines changed since the panel appeared, the
   * difference is no longer the one the owner is looking at, so the
   * panel refreshes with the new numbers instead of saving.
   */
  const saveAnyway = () => {
    const values = getValues();
    const comparison = compareInvoiceTotal(
      purchaseLinesTotalPaisa(
        values.items.map((item) => ({
          quantity: Number(item.quantity) || 0,
          purchasePrice: entryPriceToPiece(Number(item.purchasePrice) || 0, piecesFor(item.medicineId)),
        })),
      ),
      values.invoiceTotal == null || values.invoiceTotal === ""
        ? null
        : Number(values.invoiceTotal),
    );
    if (
      comparison.mismatch &&
      comparison.differencePaisa !== mismatch?.differencePaisa
    ) {
      setMismatch(comparison);
      return;
    }
    void handleSubmit(doSubmit)();
  };

  const doSubmit = (values: PurchaseFormValues) => {
    setMismatch(null);
    setError(null);
    startTransition(async () => {
      const formData = new FormData();
      formData.set("supplierId", values.supplierId);
      formData.set("branchId", values.branchId);
      formData.set("invoiceNo", values.invoiceNo);
      formData.set(
        "invoiceTotal",
        values.invoiceTotal == null ? "" : String(values.invoiceTotal),
      );
      formData.set("idempotencyKey", idempotencyKey);
      formData.set(
        "items",
        JSON.stringify(
          values.items.map((item) => ({
            ...item,
            purchasePrice: entryPriceToPiece(
              Number(item.purchasePrice) || 0,
              piecesFor(item.medicineId),
            ),
            sellingPrice: entryPriceToPiece(
              Number(item.sellingPrice) || 0,
              piecesFor(item.medicineId),
            ),
          })),
        ),
      );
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
          <PremiumSelect
            id="supplierId"
            aria-invalid={Boolean(errors.supplierId)}
            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            {...register("supplierId")}
          >
            <option value="">{p.selectSupplier}</option>
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </PremiumSelect>
          {errors.supplierId ? (
            <p role="alert" className="text-xs text-destructive">
              {errors.supplierId.message}
            </p>
          ) : null}
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="branchId">{inv.branch}</Label>
          <PremiumSelect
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
          </PremiumSelect>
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

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="flex flex-col gap-2">
          <Label htmlFor="invoiceTotal">{p.invoiceTotal}</Label>
          <Input
            id="invoiceTotal"
            type="number"
            min="0"
            step="0.01"
            inputMode="decimal"
            aria-invalid={Boolean(errors.invoiceTotal)}
            {...register("invoiceTotal")}
          />
          {errors.invoiceTotal ? (
            <p role="alert" className="text-xs text-destructive">
              {errors.invoiceTotal.message}
            </p>
          ) : (
            <p className="text-xs text-muted-foreground">
              {p.invoiceTotalHint}
            </p>
          )}
        </div>
        <div className="flex flex-col gap-2">
          <span className="text-sm font-medium leading-none">{p.itemsTotal}</span>
          <p className="flex h-10 items-center rounded-md border border-input bg-muted/50 px-3 py-2 text-sm font-medium">
            {formatBDT(liveComparison.linesTotalPaisa / 100, locale)}
          </p>
          <p className="text-xs text-muted-foreground">
            {p.invoiceCheckTolerance}
          </p>
        </div>
      </div>

      <h3 className="mt-2 text-base font-semibold">{p.items}</h3>
      {errors.items && typeof errors.items.message === "string" ? (
        <p role="alert" className="text-xs text-destructive">
          {errors.items.message}
        </p>
      ) : null}
      <div className="flex flex-col gap-3">
        {fields.map((field, index) => {
          const stripPieces = piecesFor(
            watchedItems?.[index]?.medicineId ?? "",
          );
          return (
          <div
            key={field.id}
            className="rounded-xl border border-brand-100 p-3.5 shadow-sm"
          >
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <div className="flex flex-col gap-2">
                <Label htmlFor={`items.${index}.medicineId`}>{inv.medicine}</Label>
                <PremiumSelect
                  id={`items.${index}.medicineId`}
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  {...register(`items.${index}.medicineId`)}
                >
                  <option value="">{p.selectMedicine}</option>
                  {medicines.map((m) => (
                    <option key={m.id} value={m.id}>
                      {medicineDisplayName(m.brand_name, m.strength)}
                    </option>
                  ))}
                </PremiumSelect>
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
                <Label htmlFor={`items.${index}.purchasePrice`}>{stripPieces ? inv.purchasePriceStrip : inv.purchasePrice}</Label>
                <Input
                  id={`items.${index}.purchasePrice`}
                  type="number"
                  min="0"
                  step="0.01"
                  inputMode="decimal"
                  {...register(`items.${index}.purchasePrice`)}
                />
                {stripPieces ? (
                  <p className="text-xs text-muted-foreground">
                    = {formatBDT(entryPriceToPiece(Number(watchedItems?.[index]?.purchasePrice) || 0, stripPieces), locale)} / {t.pos.piece}
                  </p>
                ) : null}
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor={`items.${index}.sellingPrice`}>{stripPieces ? inv.sellingPriceStrip : inv.sellingPrice}</Label>
                <Input
                  id={`items.${index}.sellingPrice`}
                  type="number"
                  min="0"
                  step="0.01"
                  inputMode="decimal"
                  {...register(`items.${index}.sellingPrice`)}
                />
                {stripPieces ? (
                  <p className="text-xs text-muted-foreground">
                    = {formatBDT(entryPriceToPiece(Number(watchedItems?.[index]?.sellingPrice) || 0, stripPieces), locale)} / {t.pos.piece}
                  </p>
                ) : null}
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
          );
        })}
      </div>
      {liveComparison.invoiceTotalPaisa !== null &&
      liveComparison.differencePaisa !== null ? (
        <div
          role="status"
          className={`rounded-xl border p-3 text-sm leading-relaxed ${
            liveComparison.mismatch
              ? "border-amber-500/40 bg-amber-500/10 text-amber-900 dark:text-amber-200"
              : "border-brand-100 bg-muted/50 text-muted-foreground"
          }`}
        >
          <p>
            {p.itemsTotal}:{" "}
            {formatBDT(liveComparison.linesTotalPaisa / 100, locale)} ·{" "}
            {p.invoiceTotal}:{" "}
            {formatBDT(liveComparison.invoiceTotalPaisa / 100, locale)} ·{" "}
            {p.invoiceDifference}:{" "}
            {(liveComparison.differencePaisa > 0 ? "+" : "") +
              formatBDT(liveComparison.differencePaisa / 100, locale)}
          </p>
          <p className="mt-1 text-xs">
            {liveComparison.mismatch ? p.invoiceDiffers : p.invoiceMatches}
          </p>
        </div>
      ) : null}
      {mismatch && mismatch.differencePaisa !== null ? (
        <div
          ref={mismatchRef}
          role="alert"
          className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm leading-relaxed"
        >
          <p className="flex gap-2 font-medium text-amber-900 dark:text-amber-200">
            <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            {p.invoiceCheckTitle}
          </p>
          <p className="mt-2">{p.invoiceCheckNote}</p>
          <dl className="mt-3 grid gap-2 sm:grid-cols-3">
            <div>
              <dt className="text-xs text-muted-foreground">{p.itemsTotal}</dt>
              <dd className="mt-0.5 font-medium">
                {formatBDT(mismatch.linesTotalPaisa / 100, locale)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">{p.invoiceTotal}</dt>
              <dd className="mt-0.5 font-medium">
                {mismatch.invoiceTotalPaisa !== null
                  ? formatBDT(mismatch.invoiceTotalPaisa / 100, locale)
                  : "—"}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">
                {p.invoiceDifference}
              </dt>
              <dd className="mt-0.5 font-medium">
                {(mismatch.differencePaisa > 0 ? "+" : "") +
                  formatBDT(mismatch.differencePaisa / 100, locale)}
              </dd>
            </div>
          </dl>
          <p className="mt-2 text-xs text-muted-foreground">
            {p.invoiceCheckTolerance}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button type="button" onClick={saveAnyway}>
              {p.saveAnyway}
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setMismatch(null)}
            >
              {p.reviewItems}
            </Button>
          </div>
        </div>
      ) : null}

      {/* Sticky action bar: item count, running total, Add item and
          save from anywhere in the long item list, no scroll to the
          bottom (owner 2026-12-18). */}
      <div className={cn(stickySaveBarClass, "flex flex-wrap items-center justify-between gap-3")}>
        <div className="min-w-0" aria-live="polite">
          <p className="text-sm font-medium">
            {p.itemCount.replace("{n}", String(fields.length))}
          </p>
          <p className="text-sm font-semibold">
            {formatBDT(liveComparison.linesTotalPaisa / 100, locale)}
          </p>
        </div>
        <div className="flex shrink-0 gap-2">
          <Button
            type="button"
            variant="secondary"
            className="h-11 px-3"
            onClick={() =>
              append(
                {
                  medicineId: "",
                  batchNo: "",
                  expiryDate: "",
                  quantity: 1,
                  purchasePrice: 0,
                  sellingPrice: 0,
                },
                {
                  shouldFocus: true,
                  focusName: `items.${fields.length}.medicineId`,
                },
              )
            }
          >
            <Plus className="size-4" aria-hidden="true" /> {p.addItem}
          </Button>
          <Button
            type="submit"
            className="h-11 px-3"
            disabled={isPending || mismatch !== null}
          >
            {isPending ? "…" : p.addPurchase}
          </Button>
        </div>
      </div>
    </form>
  );
}
