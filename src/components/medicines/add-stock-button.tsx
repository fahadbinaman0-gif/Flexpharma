"use client";

import { useEffect, useState, useTransition } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CircleAlert, PackagePlus } from "lucide-react";
import { BarcodeScanIcon as ScanBarcode } from "@/components/sales/scan-icons";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ExpiryDateField } from "@/components/medicines/expiry-date-field";
import { BarcodeScannerDialog } from "@/components/barcode/barcode-scanner-dialog";
import { barcodesMatch } from "@/lib/barcode";
import { useLanguage } from "@/lib/i18n/language-context";
import { medicineDisplayName } from "@/lib/search";
import { shortCompanyName } from "@/lib/medicine-labels";
import {
  quickAddStockSchema,
  type QuickAddStockValues,
} from "@/lib/validation/inventory";
import { formatBDT } from "@/lib/money";
import {
  defaultPackSize,
  entryPriceToPiece,
  piecePriceToEntry,
  piecesPerStrip,
} from "@/lib/strip-pricing";
import {
  getLastSellingPriceAction,
  quickAddStockAction,
} from "@/lib/server/inventory-actions";

/**
 * The medicine a stock dialog works on: a catalog row (POS search,
 * catalog, Directory) or the pharmacy's own medicine mapped into
 * the same shape (the POS list's out-of-stock rows, which carry
 * their medicine id instead of a catalog id).
 */
export type AddStockEntry = {
  id: string;
  brand_name: string | null;
  generic_name: string | null;
  strength: string | null;
  dosage_form: string | null;
  manufacturer: string | null;
  retail_price: number | null;
  /** Own medicine's pieces-per-strip text, when known. */
  pack_size?: string | null;
};

/**
 * The add-to-stock card itself: a small form (quantity, prices,
 * batch number, expiry). Saving adds the batch, so the medicine can
 * be sold at POS right away. The selling price starts at the
 * catalog's DGDA retail price when the catalog has one; the batch
 * number is pre-filled and editable. No redirect — the list
 * refreshes where it is.
 *
 * Two modes: a catalog row (medicineId absent — the action copies
 * the row into the pharmacy when it is not there yet) or the
 * pharmacy's own medicine (medicineId set — the batch goes straight
 * onto that medicine). The card is opened by AddStockButton below,
 * or directly by a row that is itself the button — the POS list's
 * out-of-stock rows open it on tap.
 */
export function AddStockDialog({
  entry,
  branchId,
  medicineId,
  medicineBarcode,
  canAddStock,
  open,
  onClose,
  onAdded,
}: {
  entry: AddStockEntry;
  branchId?: string;
  medicineId?: string;
  /** The pharmacy medicine's saved barcode, when known. */
  medicineBarcode?: string | null;
  canAddStock: boolean;
  open: boolean;
  onClose: () => void;
  onAdded?: () => void;
}) {
  const { t } = useLanguage();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [scanOpen, setScanOpen] = useState(false);
  // A scanned box barcode the user agreed to save: it rides with
  // the stock save and the server stores it only if the medicine
  // still has no barcode. scanNote is the line shown under the
  // scan button (matches / differs / will-save).
  const [pendingBarcode, setPendingBarcode] = useState<string | null>(null);
  const [scanPrompt, setScanPrompt] = useState<string | null>(null);
  const [scanNote, setScanNote] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const {
    register,
    handleSubmit,
    reset,
    control,
    setValue,
    getValues,
    formState: { errors, isSubmitted },
  } = useForm<QuickAddStockValues>({
    resolver: zodResolver(quickAddStockSchema),
  });
  // Strip entry (owner 2026-12-20): own medicine uses its saved
  // pack size; a catalog copy will be created with the tablet/
  // capsule default, so entry follows that.
  const stripPieces = piecesPerStrip(
    entry.pack_size ?? defaultPackSize(entry.dosage_form),
  );
  const watchedPurchasePrice = useWatch({ control, name: "purchasePrice" });
  const watchedSellingPrice = useWatch({ control, name: "sellingPrice" });

  // A fresh form on every open: a new batch number (date + random
  // part, so two quick adds never collide on the per-medicine batch
  // number) and the selling price from the catalog when it has one.
  // Runs only on the open transition — never while the user is
  // typing, so the entry object is deliberately not a dependency.
  // The error is cleared on close (see close below), not here: the
  // lint forbids setState inside an effect.
  useEffect(() => {
    if (!open) return;
    const now = new Date();
    const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}`;
    const random = Math.floor(100 + Math.random() * 900);
    reset({
      batchNo: `STK-${stamp}-${random}`,
      expiryDate: "",
      purchasePrice: "",
      sellingPrice:
        entry.retail_price === null
          ? ""
          : String(piecePriceToEntry(entry.retail_price, stripPieces)),
      quantity: "",
    });
    // No catalog price: pre-fill the selling price from the
    // pharmacy's own latest batch (user, 2026-12-08) — only while
    // the field is still empty, so a typed price is never
    // overwritten, and only while this dialog is still open.
    if (entry.retail_price === null) {
      let cancelled = false;
      getLastSellingPriceAction({
        medicineId,
        catalogId: entry.id,
      }).then((price) => {
        if (cancelled || price === null) return;
        if (String(getValues("sellingPrice") ?? "") !== "") return;
        setValue("sellingPrice", String(piecePriceToEntry(price, stripPieces)));
      });
      return () => {
        cancelled = true;
      };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!canAddStock || !open) return null;

  const close = () => {
    setError(null);
    setPendingBarcode(null);
    setScanPrompt(null);
    setScanNote(null);
    onClose();
  };

  // Camera scan of the box being received (2026-12-12): confirm
  // it is the right box when a barcode is saved; when none is
  // saved, offer to save this one so POS scanning finds the
  // medicine next time. A different saved barcode is never
  // overwritten from here.
  const onBarcodeScanned = (code: string) => {
    setScanOpen(false);
    if (medicineBarcode && medicineBarcode.trim() !== "") {
      setScanPrompt(null);
      setPendingBarcode(null);
      setScanNote(
        barcodesMatch(medicineBarcode, code)
          ? t.barcode.barcodeMatches
          : t.barcode.barcodeDiffers
              .replace("{code}", code)
              .replace("{saved}", medicineBarcode),
      );
      return;
    }
    setScanNote(null);
    setScanPrompt(code);
  };

  const onSubmit = (values: QuickAddStockValues) => {
    setError(null);
    startTransition(async () => {
      const formData = new FormData();
      if (medicineId) formData.set("medicineId", medicineId);
      else formData.set("catalogId", entry.id);
      if (branchId) formData.set("branchId", branchId);
      formData.set("batchNo", values.batchNo);
      formData.set("expiryDate", values.expiryDate);
      formData.set("purchasePrice", String(entryPriceToPiece(Number(values.purchasePrice), stripPieces)));
      formData.set("sellingPrice", String(entryPriceToPiece(Number(values.sellingPrice), stripPieces)));
      formData.set("quantity", String(values.quantity));
      if (pendingBarcode) formData.set("barcode", pendingBarcode);
      const result = await quickAddStockAction(formData);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      toast.success(t.common.saved);
      if (result.message) toast.warning(result.message);
      close();
      router.refresh();
      onAdded?.();
    });
  };

  const inv = t.inventory;
  // After a failed Save, name the fields still missing in one big
  // alert at the top: the small message under each field was easy
  // to miss, so a save blocked by an empty selling price (a catalog
  // row with no retail price leaves it blank) looked like it
  // silently did nothing. Derived at render from the live errors,
  // so the list shrinks as each field is filled; reset() on reopen
  // clears isSubmitted and the errors with it.
  const missingFields = isSubmitted
    ? (
        [
          ["quantity", inv.quantity],
          ["batchNo", inv.batchNo],
          ["purchasePrice", stripPieces ? inv.purchasePriceStrip : inv.purchasePrice],
          ["sellingPrice", stripPieces ? inv.sellingPriceStrip : inv.sellingPrice],
          ["expiryDate", inv.expiryDate],
        ] as const
      )
        .filter(([id]) => errors[id])
        .map(([, label]) => label)
    : [];
  const field = (
    id: "batchNo" | "purchasePrice" | "sellingPrice" | "quantity",
    label: string,
    inputProps?: {
      type?: string;
      min?: string;
      step?: string;
      inputMode?: "decimal" | "numeric" | "text";
    },
    hint?: string,
  ) => (
    <div className="flex flex-col gap-2">
      <Label htmlFor={`quick-stock-${id}`}>{label}</Label>
      <Input
        id={`quick-stock-${id}`}
        aria-invalid={Boolean(errors[id])}
        {...register(id)}
        {...inputProps}
      />
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
      {errors[id] ? (
        <p role="alert" className="text-xs text-destructive">
          {errors[id]?.message}
        </p>
      ) : null}
    </div>
  );

  return (
    <>
    <div
      className="fixed inset-0 z-50"
      role="dialog"
      aria-modal="true"
      aria-label={`${inv.addStock} — ${medicineDisplayName(entry.brand_name, entry.strength)}`}
    >
      <button
        type="button"
        aria-label="Close"
        onClick={close}
        className="absolute inset-0 cursor-default bg-black/40"
      />
      <div className="absolute inset-x-4 top-[8vh] mx-auto flex max-h-[85vh] max-w-lg flex-col overflow-hidden rounded-2xl bg-background shadow-[0_8px_30px_-12px_rgb(10_43_67/0.25)]">
        <div className="flex items-center justify-between gap-2 border-b px-4 py-3">
          <h2 className="text-base font-semibold">
            {inv.addStock} —{" "}
            {medicineDisplayName(entry.brand_name, entry.strength)}
          </h2>
          <Button type="button" variant="secondary" size="sm" onClick={close}>
            {t.common.cancel}
          </Button>
        </div>
        <form
          onSubmit={handleSubmit(onSubmit)}
          className="flex min-h-0 flex-1 flex-col"
          noValidate
        >
          <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
            {missingFields.length > 0 ? (
              <div
                role="alert"
                className="flex gap-2.5 rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-sm leading-relaxed text-destructive"
              >
                <CircleAlert
                  className="mt-0.5 size-4 shrink-0"
                  aria-hidden="true"
                />
                <p>
                  {inv.fillMissingFields.replace(
                    "{fields}",
                    missingFields.join(", "),
                  )}
                </p>
              </div>
            ) : null}
            {error ? (
              <div
                role="alert"
                className="flex gap-2.5 rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-sm leading-relaxed text-destructive"
              >
                <CircleAlert
                  className="mt-0.5 size-4 shrink-0"
                  aria-hidden="true"
                />
                <p>{error}</p>
              </div>
            ) : null}
            <div className="grid gap-4 sm:grid-cols-2">
              {field("quantity", inv.quantity, {
                type: "number",
                min: "1",
                step: "1",
                inputMode: "numeric",
              })}
              {field("batchNo", inv.batchNo)}
              {field(
                "purchasePrice",
                stripPieces ? inv.purchasePriceStrip : inv.purchasePrice,
                { type: "number", min: "0", step: "0.01", inputMode: "decimal" },
                stripPieces
                  ? `= ${formatBDT(entryPriceToPiece(Number(watchedPurchasePrice) || 0, stripPieces))} / ${t.pos.piece}`
                  : undefined,
              )}
              {field(
                "sellingPrice",
                stripPieces ? inv.sellingPriceStrip : inv.sellingPrice,
                { type: "number", min: "0", step: "0.01", inputMode: "decimal" },
                stripPieces
                  ? `= ${formatBDT(entryPriceToPiece(Number(watchedSellingPrice) || 0, stripPieces))} / ${t.pos.piece}`
                  : undefined,
              )}
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="quick-stock-expiryDate">
                {inv.expiryDate}
              </Label>
              <Controller
                name="expiryDate"
                control={control}
                render={({ field: { value, onChange } }) => (
                  <ExpiryDateField
                    id="quick-stock-expiryDate"
                    value={value ?? ""}
                    onChange={onChange}
                    ariaInvalid={Boolean(errors.expiryDate)}
                  />
                )}
              />
              {errors.expiryDate ? (
                <p role="alert" className="text-xs text-destructive">
                  {errors.expiryDate?.message}
                </p>
              ) : null}
            </div>
            <p className="text-xs leading-relaxed text-muted-foreground">
              {entry.generic_name
                ? `${entry.generic_name}${entry.dosage_form ? ` · ${entry.dosage_form}` : ""}${entry.manufacturer ? ` · ${shortCompanyName(entry.manufacturer)}` : ""}`
                : (entry.dosage_form ?? "")}
            </p>
            <div className="space-y-2 rounded-xl border border-brand-100 bg-brand-50/50 p-3">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="border-brand-300 text-brand-700 hover:bg-brand-50 hover:text-brand-800"
                onClick={() => setScanOpen(true)}
              >
                <ScanBarcode aria-hidden="true" />
                {t.barcode.scan}
              </Button>
              {scanPrompt ? (
                <div className="space-y-2">
                  <p className="text-sm leading-relaxed">
                    {t.barcode.savePrompt.replace("{code}", scanPrompt)}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => {
                        setPendingBarcode(scanPrompt);
                        setScanNote(
                          t.barcode.saveWithStock.replace(
                            "{code}",
                            scanPrompt,
                          ),
                        );
                        setScanPrompt(null);
                      }}
                    >
                      {t.barcode.saveBarcode}
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => setScanPrompt(null)}
                    >
                      {t.barcode.notNow}
                    </Button>
                  </div>
                </div>
              ) : null}
              {scanNote ? (
                <p className="text-sm leading-relaxed text-muted-foreground">
                  {scanNote}
                </p>
              ) : null}
            </div>
          </div>
          <div className="flex justify-end gap-2 border-t px-4 py-3">
            <Button type="button" variant="secondary" onClick={close}>
              {t.common.cancel}
            </Button>
            <Button type="submit" disabled={isPending}>
              {t.common.save}
            </Button>
          </div>
        </form>
      </div>
    </div>
    {scanOpen ? (
      <BarcodeScannerDialog
        open
        onClose={() => setScanOpen(false)}
        onDetected={onBarcodeScanned}
      />
    ) : null}
    </>
  );
}

/**
 * One-tap add to stock (2026-12-03): the button beside a catalog
 * row — POS search, the catalog list and detail page, Directory
 * brand and generic pages. One tap opens the card above; saving
 * copies the catalog row into the pharmacy when it is not there yet
 * and adds the batch, so the medicine can be sold at POS right away.
 */
export function AddStockButton({
  entry,
  branchId,
  canAddStock,
  onAdded,
}: {
  entry: AddStockEntry;
  branchId?: string;
  canAddStock: boolean;
  onAdded?: () => void;
}) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);

  if (!canAddStock) return null;

  return (
    <>
      <Button type="button" variant="secondary" size="sm" onClick={() => setOpen(true)}>
        <PackagePlus className="size-4" aria-hidden="true" />{" "}
        {t.inventory.addStock}
      </Button>
      <AddStockDialog
        entry={entry}
        branchId={branchId}
        canAddStock={canAddStock}
        open={open}
        onClose={() => setOpen(false)}
        onAdded={onAdded}
      />
    </>
  );
}
