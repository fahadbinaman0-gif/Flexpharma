"use client";

import { useEffect, useRef, useState } from "react";
import {
  Camera,
  Check,
  CheckCircle2,
  ListPlus,
  Undo2,
  CircleAlert,
  Flashlight,
  Loader2,
  Minus,
  Plus,
  Search,
  X,
} from "lucide-react";
import { BarcodeScanIcon as ScanBarcode, MedicinePhotoIcon } from "@/components/sales/scan-icons";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/lib/i18n/language-context";
import { formatBDT } from "@/lib/money";
import { posMedicineName } from "@/lib/medicine-labels";
import {
  clampVisionQty,
  decideVisionAutoAdd,
  matchVisionMedicine,
  type VisionAutoAddReason,
  type VisionIdentification,
} from "@/lib/vision-scan";
import { identifyMedicinePhotoAction } from "@/lib/server/vision-scan-actions";
import {
  isStripForm,
  scanAddQuantity,
  type ScanQtyMode,
} from "@/lib/pos-scan";
import { ScanQtyModeControl } from "@/components/sales/scan-qty-mode";
import type { SellableMedicine } from "@/lib/server/sales";

/**
 * Medicine vision scan (owner 2027-01-01): photograph the
 * strip/box itself — foil side, cut pieces and all — the
 * server reads name + remaining pieces. A high-confidence
 * exact stocked match adds to the cart by itself (owner
 * 2027-01-01 evening) with an Undo + Scan another success
 * state; anything less shows the confirm card with counted
 * qty editable. Wrong/unsure always falls back to POS
 * search or barcode scan. Photo is
 * downscaled on the phone and never stored.
 *
 * Premium polish + photo-section improvements same day:
 * guide frame, torch toggle when the camera supports it,
 * tap-to-focus, big capture button, plain processing steps,
 * low-confidence warning, tidy confirm card. Strip/Pieces
 * applies only to tablet/capsule/caplet; syrup/drops/etc.
 * confirm at 1 unit, qty still editable.
 */

type Phase =
  | { kind: "camera" }
  | { kind: "reading" }
  | { kind: "added"; entry: SellableMedicine; qty: number }
  | {
      kind: "confirm";
      idn: VisionIdentification;
      entry: SellableMedicine;
      clear: boolean;
      alternatives: SellableMedicine[];
      /** Why this did not auto-add (check banner / OOS prompt). */
      reason: VisionAutoAddReason;
    }
  | { kind: "nomatch"; idn: VisionIdentification }
  | { kind: "error"; message: string };

async function downscale(file: Blob): Promise<Blob> {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 1024 / Math.max(bitmap.width, bitmap.height));
    if (scale >= 1 && file.size < 600_000) return file;
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve) =>
      canvas.toBlob((b) => resolve(b ?? file), "image/jpeg", 0.82),
    );
  } catch {
    return file;
  }
}

/** Camera guide-frame corners over the live view. */
function FrameCorners() {
  const corner =
    "pointer-events-none absolute size-7 border-white/90 drop-shadow";
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-4">
      <span className={`${corner} left-0 top-0 rounded-tl-2xl border-l-[3px] border-t-[3px]`} />
      <span className={`${corner} right-0 top-0 rounded-tr-2xl border-r-[3px] border-t-[3px]`} />
      <span className={`${corner} bottom-0 left-0 rounded-bl-2xl border-b-[3px] border-l-[3px]`} />
      <span className={`${corner} bottom-0 right-0 rounded-br-2xl border-b-[3px] border-r-[3px]`} />
    </div>
  );
}

export function MedicineVisionDialog({
  entries,
  cartQtyByMedicine,
  scanMode,
  scanPiecesStr,
  onScanModeChange,
  onScanPiecesChange,
  onAdd,
  onAutoAdd,
  onUndoAutoAdd,
  onBringAgain,
  onWrongMedicine,
  onUseBarcode,
  onClose,
}: {
  entries: SellableMedicine[];
  cartQtyByMedicine: Map<string, number>;
  /** Same Strip/Pieces mode as barcode scan (owner 2027-01-01). */
  scanMode: ScanQtyMode;
  scanPiecesStr: string;
  onScanModeChange: (mode: ScanQtyMode) => void;
  onScanPiecesChange: (value: string) => void;
  onAdd: (entry: SellableMedicine, qty: number) => void;
  /** Auto-add path: returns qty actually added (stock-capped). */
  onAutoAdd: (entry: SellableMedicine, qty: number) => number;
  /** Undo one auto-add; false when already undone (toast path). */
  onUndoAutoAdd: (entry: SellableMedicine, qty: number) => boolean;
  /** Out-of-stock match: add to the Bring again list. */
  onBringAgain?: (entry: SellableMedicine) => void;
  onWrongMedicine: (query: string) => void;
  /** Fallback to barcode scan from an error/no-match state. */
  onUseBarcode?: () => void;
  onClose: () => void;
}) {
  const { t, locale } = useLanguage();
  const [phase, setPhase] = useState<Phase>({ kind: "camera" });
  const [qty, setQty] = useState(1);
  const [readingStep, setReadingStep] = useState(0);
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [cameraFailed, setCameraFailed] = useState(false);
  const [undone, setUndone] = useState(false);

  useEffect(() => {
    let cancelled = false;
    navigator.mediaDevices
      ?.getUserMedia({ video: { facingMode: "environment" }, audio: false })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((tr) => tr.stop());
          return;
        }
        streamRef.current = stream;
        const track = stream.getVideoTracks()[0];
        const caps = track?.getCapabilities?.() as
          | { torch?: boolean }
          | undefined;
        if (caps?.torch) setTorchSupported(true);
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          // Android Chrome does not always start playback from
          // autoPlay alone after a permission prompt.
          void videoRef.current.play().catch(() => {});
        }
      })
      .catch(() => setCameraFailed(true));
    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    };
  }, []);

  // The <video> unmounts on confirm/error; on Retake a fresh
  // element mounts with no stream — re-attach it, or the
  // camera view stays black and photo scan looks broken.
  useEffect(() => {
    if (phase.kind !== "camera" && phase.kind !== "reading") return;
    const video = videoRef.current;
    const stream = streamRef.current;
    if (video && stream && video.srcObject !== stream) {
      video.srcObject = stream;
      void video.play().catch(() => {});
    }
  }, [phase.kind]);

  // Plain processing steps while the server reads the photo.
  useEffect(() => {
    if (phase.kind !== "reading") return;
    setReadingStep(0);
    const timer = setInterval(
      () => setReadingStep((s) => Math.min(2, s + 1)),
      1100,
    );
    return () => clearInterval(timer);
  }, [phase.kind]);

  async function toggleTorch() {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: next }],
      } as unknown as MediaTrackConstraints);
      setTorchOn(next);
    } catch {
      setTorchSupported(false);
    }
  }

  function tapToFocus() {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    void track
      .applyConstraints({
        advanced: [{ focusMode: "single-shot" }],
      } as unknown as MediaTrackConstraints)
      .catch(() => {});
  }

  function modeQtyFor(entry: SellableMedicine): number {
    return Math.max(
      1,
      clampVisionQty(
        scanAddQuantity({
          packSize: entry.medicine.pack_size,
          dosageForm: entry.medicine.dosage_form,
          mode: scanMode,
          pieces: Number(scanPiecesStr),
        }),
        entry.availableQty,
        cartQtyByMedicine.get(entry.medicine.id) ?? 0,
      ),
    );
  }

  async function identify(blob: Blob) {
    setPhase({ kind: "reading" });
    const small = await downscale(blob);
    const formData = new FormData();
    formData.set("image", new File([small], "medicine.jpg", { type: "image/jpeg" }));
    const result = await identifyMedicinePhotoAction(formData).catch(
      () => ({ ok: false as const, code: "failed" as const }),
    );
    if (!result.ok) {
      const message =
        result.code === "not_configured"
          ? t.barcode.visionNotConfigured
          : result.code === "quota" || result.code === "daily_cap"
            ? t.barcode.visionQuota
            : result.code === "unreadable"
              ? t.barcode.visionUnreadable
              : t.barcode.visionFailed;
      setPhase({ kind: "error", message });
      return;
    }
    const idn = result.identification;
    const match = matchVisionMedicine(
      idn,
      entries.map((e) => ({
        ...e,
        id: e.medicine.id,
        brandName: e.medicine.brand_name,
        strength: e.medicine.strength,
        genericName: e.medicine.generic_name,
        manufacturer: e.medicine.manufacturer,
        dosageForm: e.medicine.dosage_form,
      })),
    );
    if (!match) {
      setPhase({ kind: "nomatch", idn });
      return;
    }
    const entry = match.entry;
    // Strip/Pieces mode decides the qty (1 strip = pack_size,
    // pieces = chosen count; non-strip forms = 1 unit).
    const requestedQty = scanAddQuantity({
      packSize: entry.medicine.pack_size,
      dosageForm: entry.medicine.dosage_form,
      mode: scanMode,
      pieces: Number(scanPiecesStr),
    });
    const decision = decideVisionAutoAdd({
      idn,
      match,
      requestedQty,
      availableQty: entry.availableQty,
      inCartQty: cartQtyByMedicine.get(entry.medicine.id) ?? 0,
      isStrip: isStripForm(entry.medicine.dosage_form),
    });
    if (decision.auto) {
      const added = onAutoAdd(entry, requestedQty);
      if (added === requestedQty) {
        setUndone(false);
        setPhase({ kind: "added", entry, qty: added });
        return;
      }
      // Stock moved under us — fall through to confirm.
    }
    // Confirm card: AI counted qty stays shown, qty editable.
    setQty(modeQtyFor(entry));
    setPhase({
      kind: "confirm",
      idn,
      entry,
      clear: match.clear,
      alternatives: match.alternatives,
      reason: decision.auto ? "partial_stock" : decision.reason,
    });
  }

  function capture() {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0) {
      fileRef.current?.click();
      return;
    }
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext("2d")?.drawImage(video, 0, 0);
    canvas.toBlob((b) => {
      if (b) void identify(b);
      else fileRef.current?.click();
    }, "image/jpeg", 0.9);
  }

  const confirmEntry = phase.kind === "confirm" ? phase.entry : null;
  const confirmIsStrip = confirmEntry
    ? isStripForm(confirmEntry.medicine.dosage_form)
    : false;
  const maxQty = confirmEntry
    ? Math.max(
        0,
        confirmEntry.availableQty -
          (cartQtyByMedicine.get(confirmEntry.medicine.id) ?? 0),
      )
    : 0;

  const fallbackButtons = (query: string) => (
    <div className="grid grid-cols-2 gap-2">
      <Button
        type="button"
        variant="outline"
        className="h-12 min-w-0 rounded-2xl font-bold"
        onClick={() => onWrongMedicine(query)}
      >
        <Search aria-hidden="true" />
        <span className="truncate">{t.barcode.visionWrong}</span>
      </Button>
      {onUseBarcode ? (
        <Button
          type="button"
          variant="outline"
          className="h-12 min-w-0 rounded-2xl font-bold"
          onClick={onUseBarcode}
        >
          <ScanBarcode aria-hidden="true" />
          <span className="truncate">{t.barcode.visionUseBarcode}</span>
        </Button>
      ) : (
        <Button
          type="button"
          variant="outline"
          className="h-12 min-w-0 rounded-2xl font-bold"
          onClick={() => setPhase({ kind: "camera" })}
        >
          <Camera aria-hidden="true" />
          <span className="truncate">{t.barcode.visionRetake}</span>
        </Button>
      )}
    </div>
  );

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t.barcode.visionTitle}
    >
      <div className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-[1.75rem] bg-background p-4 shadow-2xl sm:rounded-[1.75rem]">
        <div className="mb-3 flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-950 to-brand-600 text-white shadow-md shadow-brand-950/20">
              <MedicinePhotoIcon className="size-[21px]" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 className="truncate text-base font-extrabold">
                {t.barcode.visionTitle}
              </h2>
              <p className="text-sm leading-snug text-muted-foreground">
                {t.barcode.visionHint}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.barcode.scanDone}
            className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground"
          >
            <X className="size-5" aria-hidden="true" />
          </button>
        </div>

        {phase.kind === "camera" || phase.kind === "reading" ? (
          <>
            <div className="relative overflow-hidden rounded-3xl bg-black ring-1 ring-black/20">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                onClick={tapToFocus}
                className="aspect-[4/3] w-full object-cover"
              />
              <FrameCorners />
              {phase.kind === "camera" ? (
                <>
                  <p className="pointer-events-none absolute inset-x-3 bottom-3 rounded-full bg-black/55 px-3 py-1.5 text-center text-xs font-semibold text-white">
                    {t.barcode.visionGuide} · {t.barcode.visionTapFocus}
                  </p>
                  {torchSupported ? (
                    <button
                      type="button"
                      onClick={() => void toggleTorch()}
                      aria-pressed={torchOn}
                      aria-label={t.barcode.visionTorch}
                      className={`absolute right-3 top-3 flex size-11 items-center justify-center rounded-full shadow-lg ${
                        torchOn
                          ? "bg-amber-400 text-brand-950"
                          : "bg-black/55 text-white"
                      }`}
                    >
                      <Flashlight className="size-5" aria-hidden="true" />
                    </button>
                  ) : null}
                </>
              ) : (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/60 px-6 text-white">
                  <Loader2 className="size-9 animate-spin" aria-hidden="true" />
                  <ol className="space-y-1.5 text-sm font-semibold">
                    {[
                      t.barcode.visionStepPhoto,
                      t.barcode.visionStepName,
                      t.barcode.visionStepCount,
                    ].map((label, i) => (
                      <li
                        key={label}
                        className={`flex items-center gap-2 ${
                          i < readingStep
                            ? "text-emerald-300"
                            : i === readingStep
                              ? "text-white"
                              : "text-white/45"
                        }`}
                      >
                        {i < readingStep ? (
                          <Check className="size-4 shrink-0" aria-hidden="true" />
                        ) : (
                          <span className="flex size-4 shrink-0 items-center justify-center">
                            <span className="size-1.5 rounded-full bg-current" />
                          </span>
                        )}
                        {label}
                      </li>
                    ))}
                  </ol>
                </div>
              )}
            </div>
            <div className="mt-3">
              <ScanQtyModeControl
                mode={scanMode}
                piecesStr={scanPiecesStr}
                onModeChange={onScanModeChange}
                onPiecesChange={onScanPiecesChange}
              />
              <p className="mt-1.5 text-center text-xs font-medium text-muted-foreground">
                {t.barcode.scanUnitOnly}
              </p>
            </div>
            <Button
              type="button"
              className="mt-3 h-14 w-full rounded-2xl bg-gradient-to-r from-brand-950 to-brand-600 text-base font-extrabold shadow-lg shadow-brand-950/20 hover:from-brand-900 hover:to-brand-700"
              disabled={phase.kind === "reading"}
              onClick={capture}
            >
              <Camera className="size-5" aria-hidden="true" />
              {t.barcode.visionTakePhoto}
            </Button>
            {cameraFailed ? (
              <p className="mt-2 text-center text-sm text-muted-foreground">
                {t.barcode.cameraFailed}
              </p>
            ) : null}
          </>
        ) : null}

        {phase.kind === "error" ? (
          <div className="space-y-3">
            <p className="flex gap-2.5 rounded-2xl border border-destructive/25 bg-destructive/10 p-3.5 text-sm font-medium leading-relaxed text-destructive">
              <CircleAlert className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
              {phase.message}
            </p>
            <Button
              type="button"
              className="h-12 w-full rounded-2xl font-extrabold"
              onClick={() => setPhase({ kind: "camera" })}
            >
              <Camera aria-hidden="true" />
              {t.barcode.visionRetake}
            </Button>
            {fallbackButtons("")}
          </div>
        ) : null}

        {phase.kind === "nomatch" ? (
          <div className="space-y-3">
            <p className="flex gap-2.5 rounded-2xl bg-muted/70 p-3.5 text-sm font-medium leading-relaxed">
              <CircleAlert className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
              {t.barcode.visionNoMatch.replace(
                "{name}",
                [phase.idn.brand, phase.idn.strength].filter(Boolean).join(" "),
              )}
            </p>
            <Button
              type="button"
              className="h-12 w-full rounded-2xl font-extrabold"
              onClick={() => setPhase({ kind: "camera" })}
            >
              <Camera aria-hidden="true" />
              {t.barcode.visionRetake}
            </Button>
            {fallbackButtons(phase.idn.brand ?? "")}
          </div>
        ) : null}


        {phase.kind === "added" ? (
          <div className="space-y-3">
            <div className="rounded-3xl border border-emerald-200 bg-emerald-50 px-4 py-5 text-center dark:border-emerald-900 dark:bg-emerald-950/50">
              <CheckCircle2
                className="mx-auto size-11 text-emerald-600 dark:text-emerald-400"
                aria-hidden="true"
              />
              <p className="mt-2 text-sm font-extrabold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
                {t.barcode.visionAddedTitle}
              </p>
              <p className="mt-1 break-words text-lg font-extrabold leading-snug">
                {posMedicineName(
                  phase.entry.medicine.brand_name,
                  phase.entry.medicine.strength,
                  phase.entry.medicine.dosage_form,
                )}
              </p>
              <p className="mt-1 text-sm font-bold text-muted-foreground">
                {t.barcode.visionAddedQty.replace("{qty}", String(phase.qty))}
                {" · "}
                {formatBDT(phase.entry.unitPrice * phase.qty, locale)}
              </p>
            </div>
            <Button
              type="button"
              className="h-14 w-full rounded-2xl bg-gradient-to-r from-brand-950 to-brand-600 text-base font-extrabold shadow-lg shadow-brand-950/20 hover:from-brand-900 hover:to-brand-700"
              onClick={() => setPhase({ kind: "camera" })}
            >
              <Camera className="size-5" aria-hidden="true" />
              {t.barcode.visionScanAnother}
            </Button>
            <div className="grid grid-cols-2 gap-2">
              <Button
                type="button"
                variant="outline"
                className="h-12 min-w-0 rounded-2xl font-bold"
                disabled={undone}
                onClick={() => {
                  if (onUndoAutoAdd(phase.entry, phase.qty)) setUndone(true);
                  else setUndone(true);
                }}
              >
                <Undo2 aria-hidden="true" />
                <span className="truncate">{t.barcode.visionUndo}</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                className="h-12 min-w-0 rounded-2xl font-bold"
                onClick={onClose}
              >
                <Check aria-hidden="true" />
                <span className="truncate">{t.barcode.scanDone}</span>
              </Button>
            </div>
          </div>
        ) : null}

        {phase.kind === "confirm" && confirmEntry ? (
          <div className="space-y-3">
            {phase.idn.confidence < 0.8 ? (
              <p className="flex items-center gap-2 rounded-2xl border border-amber-300/60 bg-amber-50 px-3.5 py-2.5 text-sm font-bold text-amber-800 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-200">
                <CircleAlert className="size-5 shrink-0" aria-hidden="true" />
                {t.barcode.visionLowConfidence}
              </p>
            ) : null}
            {phase.idn.confidence >= 0.8 && phase.reason !== "out_of_stock" ? (
              <p className="flex items-center gap-2 rounded-2xl border border-amber-300/60 bg-amber-50 px-3.5 py-2.5 text-sm font-bold text-amber-800 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-200">
                <CircleAlert className="size-5 shrink-0" aria-hidden="true" />
                {t.barcode.visionCheckBeforeAdd}
              </p>
            ) : null}
            {phase.reason === "out_of_stock" || maxQty <= 0 ? (
              <div className="space-y-2 rounded-2xl border border-destructive/25 bg-destructive/10 p-3.5">
                <p className="text-sm font-bold text-destructive">
                  {t.barcode.visionNoStock}
                </p>
                {onBringAgain ? (
                  <Button
                    type="button"
                    variant="outline"
                    className="h-11 w-full rounded-2xl font-bold"
                    onClick={() => onBringAgain(confirmEntry)}
                  >
                    <ListPlus aria-hidden="true" />
                    {t.pos.bringAgain}
                  </Button>
                ) : null}
              </div>
            ) : null}
            {!phase.clear && phase.alternatives.length > 0 ? (
              <div>
                <p className="mb-1.5 text-sm font-bold">
                  {t.barcode.visionPickMatch}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {[confirmEntry, ...phase.alternatives].map((e) => (
                    <button
                      key={e.medicine.id}
                      type="button"
                      aria-pressed={e.medicine.id === confirmEntry.medicine.id}
                      onClick={() => {
                        setQty(modeQtyFor(e));
                        setPhase({ ...phase, entry: e, clear: true });
                      }}
                      className={`min-h-10 rounded-full border px-3.5 py-2 text-sm font-bold ${
                        e.medicine.id === confirmEntry.medicine.id
                          ? "border-brand-700 bg-brand-700 text-white shadow-sm"
                          : "border-border bg-background"
                      }`}
                    >
                      {posMedicineName(
                        e.medicine.brand_name,
                        e.medicine.strength,
                        e.medicine.dosage_form,
                      )}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
            <div className="overflow-hidden rounded-3xl border bg-card shadow-sm">
              <div className="bg-gradient-to-r from-brand-950 to-brand-700 px-4 py-3.5 text-white">
                <p className="break-words text-lg font-extrabold leading-snug">
                  {posMedicineName(
                    confirmEntry.medicine.brand_name,
                    confirmEntry.medicine.strength,
                    confirmEntry.medicine.dosage_form,
                  )}
                </p>
                <p className="mt-0.5 break-words text-sm text-white/75">
                  {[confirmEntry.medicine.generic_name, confirmEntry.medicine.manufacturer]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 px-4 py-3">
                <span className="rounded-full bg-brand-50 px-2.5 py-1 text-sm font-bold text-brand-900 dark:bg-brand-950 dark:text-brand-200">
                  {t.barcode.visionEach.replace(
                    "{price}",
                    formatBDT(confirmEntry.unitPrice, locale),
                  )}
                </span>
                <span className="rounded-full bg-muted px-2.5 py-1 text-sm font-bold text-muted-foreground">
                  {t.barcode.visionInStock.replace(
                    "{qty}",
                    String(confirmEntry.availableQty),
                  )}
                </span>
                {confirmIsStrip ? (
                  <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-sm font-bold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                    {t.barcode.visionCounted.replace(
                      "{qty}",
                      String(phase.idn.qtyRemaining ?? qty),
                    )}
                  </span>
                ) : (
                  <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-sm font-bold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                    {t.barcode.scanUnitOnly}
                  </span>
                )}
              </div>
            </div>
            <div className="rounded-2xl border bg-card p-3">
              <div className="mb-2 flex items-center justify-between gap-2">
                <p className="text-sm font-bold">
                  {confirmIsStrip
                    ? t.barcode.visionQty
                    : t.barcode.visionQtyUnit}
                </p>
                {confirmIsStrip ? (
                  <span className="rounded-full bg-brand-50 px-2.5 py-1 text-xs font-extrabold text-brand-800 dark:bg-brand-950 dark:text-brand-200">
                    {scanMode === "strip"
                      ? t.barcode.modeStrip
                      : `${t.barcode.modePieces} · ${scanPiecesStr}`}
                  </span>
                ) : null}
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="size-12 shrink-0 rounded-2xl"
                  aria-label="-"
                  onClick={() => setQty((q) => Math.max(1, q - 1))}
                >
                  <Minus className="size-5" aria-hidden="true" />
                </Button>
                <span className="min-w-12 text-center text-2xl font-extrabold tabular-nums">
                  {qty}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="size-12 shrink-0 rounded-2xl"
                  aria-label="+"
                  onClick={() =>
                    setQty((q) => Math.min(Math.max(1, maxQty), q + 1))
                  }
                >
                  <Plus className="size-5" aria-hidden="true" />
                </Button>
                {confirmIsStrip ? (
                  <div className="flex flex-1 gap-1.5">
                    {[1, 5, 7, 10].map((n) => (
                      <button
                        key={n}
                        type="button"
                        aria-pressed={qty === n}
                        onClick={() => setQty(Math.min(n, Math.max(1, maxQty)))}
                        className={`h-11 min-w-0 flex-1 rounded-full border text-sm font-extrabold ${
                          qty === n
                            ? "border-brand-700 bg-brand-700 text-white shadow-sm"
                            : "border-border text-muted-foreground"
                        }`}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            </div>
            <Button
              type="button"
              className="h-14 w-full rounded-2xl bg-gradient-to-r from-brand-950 to-brand-600 text-base font-extrabold shadow-lg shadow-brand-950/20 hover:from-brand-900 hover:to-brand-700"
              disabled={maxQty <= 0}
              onClick={() => onAdd(confirmEntry, qty)}
            >
              <Check className="size-5" aria-hidden="true" />
              {t.barcode.visionAdd}
            </Button>
            <div className="grid grid-cols-2 gap-2">
              <Button
                type="button"
                variant="outline"
                className="h-12 min-w-0 rounded-2xl font-bold"
                onClick={() => onWrongMedicine(phase.idn.brand ?? "")}
              >
                <Search aria-hidden="true" />
                <span className="truncate">{t.barcode.visionWrong}</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                className="h-12 min-w-0 rounded-2xl font-bold"
                onClick={() => setPhase({ kind: "camera" })}
              >
                <Camera aria-hidden="true" />
                <span className="truncate">{t.barcode.visionRetake}</span>
              </Button>
            </div>
          </div>
        ) : null}

        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void identify(f);
            e.target.value = "";
          }}
        />
      </div>
    </div>
  );
}
