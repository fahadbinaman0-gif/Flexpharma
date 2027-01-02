"use client";

import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CircleAlert } from "lucide-react";
import { BarcodeScanIcon as ScanBarcode } from "@/components/sales/scan-icons";
import { Button } from "@/components/ui/button";
import {
  PREMIUM_INPUT,
  PREMIUM_LABEL,
  PREMIUM_SUBMIT,
} from "@/components/inventory/premium-styles";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { BarcodeScannerDialog } from "@/components/barcode/barcode-scanner-dialog";
import { useLanguage } from "@/lib/i18n/language-context";
import {
  medicineSchema,
  type MedicineFormValues,
} from "@/lib/validation/inventory";
import {
  createMedicineAction,
  updateMedicineAction,
} from "@/lib/server/inventory-actions";

/**
 * Medicine form (Phase 3) — used for both adding and editing.
 * Client-side Zod validation mirrors the server action; the server
 * re-checks everything. Medicine data is entered by the pharmacy —
 * nothing here invents names, generics, manufacturers or prices.
 */
export function MedicineForm({
  medicineId,
  defaultValues,
}: {
  medicineId?: string;
  defaultValues?: Partial<MedicineFormValues>;
}) {
  const { t } = useLanguage();
  const [error, setError] = useState<string | null>(null);
  const [scanOpen, setScanOpen] = useState(false);
  const [isPending, startTransition] = useTransition();

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<MedicineFormValues>({
    resolver: zodResolver(medicineSchema),
    defaultValues: {
      brandName: defaultValues?.brandName ?? "",
      genericName: defaultValues?.genericName ?? "",
      strength: defaultValues?.strength ?? "",
      dosageForm: defaultValues?.dosageForm ?? "",
      manufacturer: defaultValues?.manufacturer ?? "",
      barcode: defaultValues?.barcode ?? "",
      packSize: defaultValues?.packSize ?? "",
      unit: defaultValues?.unit ?? "",
      minStock: defaultValues?.minStock ?? 10,
    },
  });

  const onSubmit = (values: MedicineFormValues) => {
    setError(null);
    startTransition(async () => {
      const formData = new FormData();
      for (const [key, value] of Object.entries(values)) {
        formData.set(key, value == null ? "" : String(value));
      }
      const result = medicineId
        ? await updateMedicineAction(medicineId, formData)
        : await createMedicineAction(formData);
      if (!result.ok) setError(result.error);
      // On success the action redirects to the medicine page.
    });
  };

  const field = (
    id: keyof MedicineFormValues,
    label: string,
    input: React.ReactNode,
  ) => (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id} className={PREMIUM_LABEL}>{label}</Label>
      {input}
      {errors[id] ? (
        <p role="alert" className="text-xs text-destructive">
          {errors[id]?.message}
        </p>
      ) : null}
    </div>
  );

  const inv = t.inventory;
  return (
    <>
    <form onSubmit={handleSubmit(onSubmit)} className="flex min-w-0 flex-col gap-4" noValidate>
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
        "brandName",
        inv.brandName,
        <Input className={PREMIUM_INPUT} id="brandName" aria-invalid={Boolean(errors.brandName)} {...register("brandName")} />,
      )}
      <div className="grid min-w-0 gap-4 sm:grid-cols-2">
        {field(
          "genericName",
          inv.genericName,
          <Input className={PREMIUM_INPUT} id="genericName" {...register("genericName")} />,
        )}
        {field(
          "strength",
          inv.strength,
          <Input className={PREMIUM_INPUT} id="strength" placeholder="500mg" {...register("strength")} />,
        )}
        {field(
          "dosageForm",
          inv.dosageForm,
          <Input className={PREMIUM_INPUT} id="dosageForm" placeholder="Tablet" {...register("dosageForm")} />,
        )}
        {field(
          "manufacturer",
          inv.manufacturer,
          <Input className={PREMIUM_INPUT} id="manufacturer" {...register("manufacturer")} />,
        )}
        {field(
          "barcode",
          inv.barcode,
          <div className="flex gap-2">
            <Input
              id="barcode"
              inputMode="numeric"
              className={`${PREMIUM_INPUT} flex-1`}
              {...register("barcode")}
            />
            <Button
              type="button"
              variant="outline"
              className="h-11 shrink-0 rounded-xl border-brand-300 text-brand-700 hover:bg-brand-50 hover:text-brand-800 dark:border-white/15 dark:hover:bg-white/5"
              onClick={() => setScanOpen(true)}
              aria-label={t.barcode.scan}
            >
              <ScanBarcode aria-hidden="true" />
            </Button>
          </div>,
        )}
        {field(
          "packSize",
          inv.piecesPerStrip,
          <>
            <Input className={PREMIUM_INPUT} id="packSize" placeholder="10" inputMode="numeric" {...register("packSize")} />
            <p className="text-xs text-muted-foreground">{inv.piecesPerStripHint}</p>
          </>,
        )}
        {field(
          "unit",
          inv.unit,
          <Input className={PREMIUM_INPUT} id="unit" placeholder="tablet" {...register("unit")} />,
        )}
        {field(
          "minStock",
          inv.minStock,
          <Input className={PREMIUM_INPUT}
            id="minStock"
            type="number"
            min="0"
            step="1"
            inputMode="numeric"
            {...register("minStock")}
          />,
        )}
      </div>

      <Button type="submit" className={PREMIUM_SUBMIT} disabled={isPending}>
        {isPending ? t.common.saving : inv.saveMedicine}
      </Button>
    </form>
    {scanOpen ? (
      <BarcodeScannerDialog
        open
        onClose={() => setScanOpen(false)}
        onDetected={(code) => {
          setValue("barcode", code, { shouldDirty: true });
          setScanOpen(false);
        }}
      />
    ) : null}
    </>
  );
}
