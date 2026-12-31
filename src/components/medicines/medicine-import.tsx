"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CircleAlert,
  CircleCheck,
  Download,
  FileSpreadsheet,
  Upload,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { useLanguage } from "@/lib/i18n/language-context";
import {
  IMPORT_FIELDS,
  IMPORT_TEMPLATE_CSV,
  type ImportErrorCode,
  type ImportMapping,
  type MedicineImportPreview,
  type MedicineImportResult,
} from "@/lib/medicine-import";
import {
  commitMedicineImportAction,
  previewMedicineImportAction,
} from "@/lib/server/medicine-import-actions";
import { medicineDisplayName } from "@/lib/search";
import { PremiumSelect } from "@/components/ui/premium-select";

const MAX_RENDERED_ROWS = 500;

const STATUS_STYLES: Record<string, string> = {
  catalog:
    "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
  create:
    "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
  existing:
    "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300",
  duplicate:
    "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
  invalid: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300",
};

/**
 * Excel / CSV import screen: choose a file, match columns, preview
 * every row's fate, then confirm. The file itself is sent to the
 * server for both preview and commit (the server re-parses and
 * re-classifies at commit), so what imports is never based on rows
 * the browser could have edited. `initialPreview` exists only so a
 * screenshot harness can render the real component with sample data.
 */
export function MedicineImport({
  branchName,
  initialPreview,
}: {
  branchName: string;
  initialPreview?: MedicineImportPreview;
}) {
  const { t } = useLanguage();
  const router = useRouter();
  const s = t.medicineImport;
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<MedicineImportPreview | null>(
    initialPreview ?? null,
  );
  const [mapping, setMapping] = useState<ImportMapping | null>(
    initialPreview?.mapping ?? null,
  );
  const [errorCode, setErrorCode] = useState<ImportErrorCode | null>(null);
  const [result, setResult] = useState<MedicineImportResult | null>(null);
  const [isChecking, startChecking] = useTransition();
  const [isImporting, startImporting] = useTransition();

  const mappingChanged = useMemo(() => {
    if (!preview || !mapping) return false;
    return JSON.stringify(mapping) !== JSON.stringify(preview.mapping);
  }, [mapping, preview]);

  const importable =
    preview !== null &&
    !preview.plan.exceeded &&
    preview.summary.newMedicines + preview.summary.batchesToAdd > 0;

  const buildFormData = (): FormData | null => {
    if (!file) {
      setErrorCode("noFile");
      return null;
    }
    const formData = new FormData();
    formData.set("file", file);
    if (mapping) formData.set("mapping", JSON.stringify(mapping));
    return formData;
  };

  const onCheck = () => {
    const formData = buildFormData();
    if (!formData) return;
    setErrorCode(null);
    setResult(null);
    startChecking(async () => {
      const response = await previewMedicineImportAction(formData);
      if (!response.ok) {
        setErrorCode(response.errorCode);
        return;
      }
      setPreview(response.preview);
      setMapping(response.preview.mapping);
    });
  };

  const onImport = () => {
    const formData = buildFormData();
    if (!formData || mappingChanged) return;
    setErrorCode(null);
    startImporting(async () => {
      const response = await commitMedicineImportAction(formData);
      if (!response.ok) {
        setErrorCode(response.errorCode);
        if (response.preview) {
          setPreview(response.preview);
          setMapping(response.preview.mapping);
        }
        return;
      }
      setResult(response.result);
      router.refresh();
    });
  };

  const onDownloadTemplate = () => {
    const blob = new Blob([IMPORT_TEMPLATE_CSV], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "flexpharma-medicine-import-sample.csv";
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const startOver = () => {
    setFile(null);
    setPreview(null);
    setMapping(null);
    setResult(null);
    setErrorCode(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const summaryItems = preview
    ? [
        [s.summaryTotal, preview.summary.totalRows],
        [s.summaryNewMedicines, preview.summary.newMedicines],
        [s.summaryBatches, preview.summary.batchesToAdd],
        [s.summaryDuplicate, preview.summary.duplicate],
        [s.summaryInvalid, preview.summary.invalid],
        [s.summaryWarnings, preview.summary.warnings],
      ] as const
    : [];

  return (
    <div className="flex min-w-0 flex-col gap-6">
      {errorCode ? (
        <div
          role="alert"
          className="flex gap-2.5 rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-sm leading-relaxed text-destructive"
        >
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p>{s.errors[errorCode]}</p>
        </div>
      ) : null}

      <Card>
        <CardContent className="flex flex-col gap-4 pt-6">
          <div>
            <h2 className="text-base font-semibold">{s.uploadTitle}</h2>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
              {s.uploadHint}
            </p>
          </div>
          <div className="flex min-w-0 flex-wrap items-center gap-3">
            <input
              ref={fileInputRef}
              id="medicine-import-file"
              type="file"
              accept=".xlsx,.csv"
              className="sr-only"
              onChange={(event) => {
                const chosen = event.target.files?.[0] ?? null;
                setFile(chosen);
                setPreview(null);
                setMapping(null);
                setResult(null);
                setErrorCode(null);
              }}
            />
            <Button
              type="button"
              variant="secondary"
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload className="size-4" aria-hidden="true" />
              {s.chooseFile}
            </Button>
            <span className="min-w-0 truncate text-sm text-muted-foreground">
              {file?.name ?? preview?.fileName ?? s.noFileChosen}
            </span>
          </div>
          <div className="flex min-w-0 flex-wrap items-center gap-3">
            <Button type="button" variant="outline" onClick={onDownloadTemplate}>
              <Download className="size-4" aria-hidden="true" />
              {s.downloadTemplate}
            </Button>
            <span className="text-sm text-muted-foreground">
              {s.templateHint}
            </span>
          </div>
          <div className="rounded-xl bg-muted/60 p-3 text-sm leading-relaxed text-muted-foreground">
            <p className="font-medium text-foreground">{s.defaultsTitle}</p>
            <p className="mt-1">
              {s.defaultsBody.replace("{branch}", branchName)}
            </p>
          </div>
          <div>
            <Button
              type="button"
              onClick={onCheck}
              disabled={isChecking || isImporting || (!file && !preview)}
            >
              <FileSpreadsheet className="size-4" aria-hidden="true" />
              {isChecking ? s.checking : s.checkFile}
            </Button>
          </div>
        </CardContent>
      </Card>

      {preview && mapping ? (
        <Card>
          <CardContent className="flex flex-col gap-4 pt-6">
            <div>
              <h2 className="text-base font-semibold">{s.mappingTitle}</h2>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                {s.mappingHint}
              </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {IMPORT_FIELDS.map((field) => (
                <div key={field} className="flex min-w-0 flex-col gap-2">
                  <Label htmlFor={`import-mapping-${field}`}>
                    {s.fields[field]}
                  </Label>
                  <PremiumSelect
                    id={`import-mapping-${field}`}
                    className="flex h-10 w-full min-w-0 rounded-md border border-input bg-background px-3 py-2 text-sm"
                    value={mapping[field] === null ? -1 : mapping[field]}
                    onChange={(event) => {
                      const value = Number(event.target.value);
                      setMapping((current) =>
                        current
                          ? {
                              ...current,
                              [field]: value === -1 ? null : value,
                            }
                          : current,
                      );
                    }}
                  >
                    <option value={-1}>{s.ignoreColumn}</option>
                    {preview.headers.map((header, index) => (
                      <option key={index} value={index}>
                        {header.trim() === ""
                          ? s.columnLabel.replace("{n}", String(index + 1))
                          : header}
                      </option>
                    ))}
                  </PremiumSelect>
                </div>
              ))}
            </div>
            {mappingChanged ? (
              <p className="text-sm font-medium text-amber-700 dark:text-amber-300">
                {s.mappingChanged}
              </p>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      {preview ? (
        <Card>
          <CardContent className="flex flex-col gap-4 pt-6">
            <div>
              <h2 className="text-base font-semibold">{s.previewTitle}</h2>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                {s.previewHint}
              </p>
              {preview.ignoredEmptyRows > 0 ? (
                <p className="mt-1 text-sm text-muted-foreground">
                  {s.ignoredEmptyRows.replace(
                    "{n}",
                    String(preview.ignoredEmptyRows),
                  )}
                </p>
              ) : null}
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              {summaryItems.map(([label, value]) => (
                <div
                  key={label}
                  className="min-w-0 rounded-xl border bg-background p-3"
                >
                  <p className="truncate text-xs text-muted-foreground">
                    {label}
                  </p>
                  <p className="mt-1 text-xl font-bold">{value}</p>
                </div>
              ))}
            </div>

            {preview.plan.exceeded ? (
              <div
                role="alert"
                className="flex gap-2.5 rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-sm leading-relaxed text-destructive"
              >
                <CircleAlert
                  className="mt-0.5 size-4 shrink-0"
                  aria-hidden="true"
                />
                <p>
                  {s.planLimit
                    .replace("{current}", String(preview.plan.currentMedicines))
                    .replace("{new}", String(preview.plan.newMedicines))
                    .replace("{max}", String(preview.plan.maxMedicines ?? ""))}
                </p>
              </div>
            ) : null}

            <div className="min-w-0 overflow-x-auto rounded-xl border">
              <table className="w-full min-w-[920px] text-left text-sm">
                <thead className="bg-muted/60 text-xs text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2 font-medium">{s.tableRow}</th>
                    <th className="px-3 py-2 font-medium">{s.tableMedicine}</th>
                    <th className="px-3 py-2 font-medium">{s.tableQuantity}</th>
                    <th className="px-3 py-2 font-medium">{s.tableBatch}</th>
                    <th className="px-3 py-2 font-medium">{s.tableExpiry}</th>
                    <th className="px-3 py-2 font-medium">{s.tablePurchase}</th>
                    <th className="px-3 py-2 font-medium">{s.tableSelling}</th>
                    <th className="px-3 py-2 font-medium">{s.tableStatus}</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.rows.slice(0, MAX_RENDERED_ROWS).map((row) => (
                    <tr key={row.rowNumber} className="border-t align-top">
                      <td className="px-3 py-2 text-muted-foreground">
                        {row.rowNumber}
                      </td>
                      <td className="min-w-0 px-3 py-2">
                        <p className="font-medium">
                          {medicineDisplayName(
                            row.resolved.brandName,
                            row.resolved.strength,
                          ) || "—"}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {[
                            row.resolved.genericName,
                            row.resolved.dosageForm,
                            row.resolved.manufacturer,
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </p>
                      </td>
                      <td className="px-3 py-2">{row.quantity}</td>
                      <td className="px-3 py-2">{row.batchNo ?? "—"}</td>
                      <td className="px-3 py-2">{row.expiryDate ?? "—"}</td>
                      <td className="px-3 py-2">
                        {preview.purchasePriceHidden
                          ? s.purchaseHidden
                          : row.purchasePrice}
                      </td>
                      <td className="px-3 py-2">{row.sellingPrice ?? "—"}</td>
                      <td className="min-w-56 px-3 py-2">
                        <span
                          className={`inline-block rounded-full px-2.5 py-1 text-xs font-medium ${STATUS_STYLES[row.status]}`}
                        >
                          {s.statuses[row.status]}
                        </span>
                        {row.reasons.length > 0 ? (
                          <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-xs leading-relaxed text-muted-foreground">
                            {row.reasons.map((reason) => (
                              <li key={reason}>{s.reasons[reason]}</li>
                            ))}
                          </ul>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {preview.rows.length > MAX_RENDERED_ROWS ? (
              <p className="text-sm text-muted-foreground">
                {s.showingFirstRows.replace(
                  "{n}",
                  String(MAX_RENDERED_ROWS),
                )}
              </p>
            ) : null}

            {!result ? (
              <div className="flex flex-wrap items-center gap-3">
                <Button
                  type="button"
                  onClick={onImport}
                  disabled={
                    isImporting || isChecking || mappingChanged || !importable
                  }
                >
                  {isImporting ? s.importing : s.confirmImport}
                </Button>
                {!importable && !preview.plan.exceeded ? (
                  <span className="text-sm text-muted-foreground">
                    {s.nothingToImport}
                  </span>
                ) : null}
              </div>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      {result ? (
        <Card>
          <CardContent className="flex flex-col gap-4 pt-6">
            <div className="flex items-center gap-2">
              <CircleCheck
                className="size-5 text-emerald-600"
                aria-hidden="true"
              />
              <h2 className="text-base font-semibold">{s.resultTitle}</h2>
            </div>
            <ul className="list-disc space-y-1 pl-5 text-sm leading-relaxed">
              <li>
                {s.resultCreated.replace(
                  "{n}",
                  String(result.createdMedicines),
                )}
              </li>
              <li>
                {s.resultBatches.replace("{n}", String(result.addedBatches))}
              </li>
              <li>
                {s.resultSkipped.replace("{n}", String(result.skippedRows))}
              </li>
              {result.failedRows.length > 0 ? (
                <li>
                  {s.resultFailed.replace(
                    "{n}",
                    String(result.failedRows.length),
                  )}
                </li>
              ) : null}
            </ul>
            {result.failedRows.length > 0 ? (
              <ul className="list-disc space-y-1 pl-5 text-sm leading-relaxed text-destructive">
                {result.failedRows.map((failed) => (
                  <li key={failed.rowNumber}>
                    {s.resultFailedRow
                      .replace("{row}", String(failed.rowNumber))
                      .replace("{message}", failed.message)}
                  </li>
                ))}
              </ul>
            ) : null}
            <div className="flex flex-wrap gap-3">
              <Button asChild>
                <Link href="/medicines">{s.viewMedicines}</Link>
              </Button>
              <Button asChild variant="secondary">
                <Link href="/inventory">{s.viewInventory}</Link>
              </Button>
              <Button type="button" variant="outline" onClick={startOver}>
                {s.startOver}
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
