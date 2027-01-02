"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Check, CircleAlert } from "lucide-react";
import { BarcodeScanIcon as ScanBarcode } from "@/components/sales/scan-icons";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/lib/i18n/language-context";
import { acceptScannedBarcode } from "@/lib/barcode";
import { ScanDuplicateGuard } from "@/lib/pos-scan";

/**
 * Camera barcode scanner (owner request 2026-12-12, from a
 * PharmaTrack "Receive Stock — scan barcodes" screenshot).
 *
 * Opens the device camera (rear camera preferred on phones) and
 * decodes medicine-box barcodes: EAN-13, EAN-8, UPC-A, UPC-E and
 * Code 128. The native BarcodeDetector API is used when the
 * browser has it (Chrome/Android); otherwise the ZXing library is
 * loaded on demand (Safari/iPhone, Firefox) so it never weighs
 * down the first page load. A decoded value must pass the
 * plausibility + check-digit gate in src/lib/barcode.ts before it
 * is handed back, so a camera misread keeps scanning instead of
 * looking up the wrong medicine.
 *
 * Continuous mode (POS scan-to-cart, owner 2027-01-01): the
 * camera stays open and every accepted barcode is handed back
 * one after another, so a whole sale can be scanned strip by
 * strip. The duplicate guard (src/lib/pos-scan.ts) stops a
 * barcode held in front of the camera adding repeatedly; the
 * same box scanned again after leaving the frame adds again.
 * `paused` stops the camera while another dialog (barcode
 * link) is on top and restarts it after. Single-shot callers
 * (medicine form, add stock) keep the old close-on-scan flow.
 *
 * Permission denied, no camera and insecure (non-https) contexts
 * each get a clear EN/BN message with the type-it-instead way out
 * — never a dead button. Camera tracks stop on close, on success
 * and on unmount. The dialog renders beside any form (never
 * inside one) at z-[60] so it can open over the Add stock dialog.
 */

type ScannerState =
  | "starting"
  | "scanning"
  | "permissionDenied"
  | "noCamera"
  | "insecureContext"
  | "cameraFailed";

// Minimal shape of the native BarcodeDetector API (not yet in
// TypeScript's DOM lib everywhere).
type DetectedBarcode = { rawValue: string };
type BarcodeDetectorLike = {
  detect: (source: HTMLVideoElement) => Promise<DetectedBarcode[]>;
};
type BarcodeDetectorCtor = new (options?: {
  formats?: string[];
}) => BarcodeDetectorLike;

const NATIVE_FORMATS = ["ean_13", "ean_8", "upc_a", "upc_e", "code_128"];

export type ScannerFeedback = {
  id: number;
  kind: "success" | "error";
  text: string;
};

export function BarcodeScannerDialog({
  open,
  onClose,
  onDetected,
  continuous = false,
  paused = false,
  feedback = null,
  footer = null,
}: {
  open: boolean;
  onClose: () => void;
  onDetected: (code: string) => void;
  /** Keep the camera open, handing back scan after scan. */
  continuous?: boolean;
  /** Stop the camera while another dialog sits on top. */
  paused?: boolean;
  /** Brief result line over the camera (continuous mode). */
  feedback?: ScannerFeedback | null;
  /** Controls under the camera (qty mode, cart total, Done). */
  footer?: ReactNode;
}) {
  const { t } = useLanguage();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [state, setState] = useState<ScannerState>("starting");
  // The callback identity changes per render in parents; keep the
  // latest in a ref so the camera effect runs once per open.
  const onDetectedRef = useRef(onDetected);
  useEffect(() => {
    onDetectedRef.current = onDetected;
  }, [onDetected]);

  useEffect(() => {
    if (!open || paused) return;
    let cancelled = false;
    let stream: MediaStream | null = null;
    let rafId = 0;
    let zxingControls: { stop: () => void } | null = null;
    let finished = false;
    const guard = new ScanDuplicateGuard();

    const stopAll = () => {
      cancelAnimationFrame(rafId);
      zxingControls?.stop();
      stream?.getTracks().forEach((track) => track.stop());
      stream = null;
    };

    const succeed = (raw: string) => {
      if (finished || cancelled) return;
      const code = acceptScannedBarcode(raw);
      if (!code) return; // misread — keep scanning
      if (continuous) {
        // Held in front of the camera, the same box decodes
        // every frame — the guard lets it act once until it
        // leaves the frame (or the cooldown passes).
        if (!guard.tryAccept(code, Date.now())) return;
        onDetectedRef.current(code);
        return;
      }
      finished = true;
      stopAll();
      onDetectedRef.current(code);
    };

    const start = async () => {
      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
        if (!cancelled) setState("insecureContext");
        return;
      }
      let media: MediaStream;
      try {
        media = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: "environment" },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
      } catch (error) {
        if (cancelled) return;
        const name = error instanceof DOMException ? error.name : "";
        if (name === "NotAllowedError" || name === "SecurityError") {
          setState("permissionDenied");
        } else if (
          name === "NotFoundError" ||
          name === "OverconstrainedError" ||
          name === "DevicesNotFoundError"
        ) {
          setState("noCamera");
        } else {
          setState("cameraFailed");
        }
        return;
      }
      if (cancelled) {
        media.getTracks().forEach((track) => track.stop());
        return;
      }
      stream = media;
      const video = videoRef.current;
      if (!video) {
        stopAll();
        return;
      }
      video.srcObject = media;
      try {
        await video.play();
      } catch {
        // Autoplay of a muted inline stream is allowed; if a
        // browser still refuses, the ZXing/native loop below will
        // simply see no frames and the user can close and retry.
      }
      if (cancelled) {
        stopAll();
        return;
      }
      setState("scanning");

      const Detector = (
        window as unknown as { BarcodeDetector?: BarcodeDetectorCtor }
      ).BarcodeDetector;
      if (Detector) {
        let detector: BarcodeDetectorLike;
        try {
          detector = new Detector({ formats: NATIVE_FORMATS });
        } catch {
          detector = new Detector();
        }
        const tick = async () => {
          if (cancelled || finished) return;
          try {
            const results = await detector.detect(video);
            if (continuous) {
              guard.noteFrame(
                results
                  .map((result) => acceptScannedBarcode(result.rawValue))
                  .filter((code): code is string => code !== null),
                Date.now(),
              );
            }
            for (const result of results) succeed(result.rawValue);
          } catch {
            // A frame that cannot be read yet — try the next one.
          }
          if (!cancelled && !finished) {
            rafId = requestAnimationFrame(() => void tick());
          }
        };
        void tick();
        return;
      }

      // Fallback decoder (Safari/iPhone, Firefox): loaded only
      // when the native API is missing.
      try {
        const [{ BrowserMultiFormatReader }, { BarcodeFormat, DecodeHintType }] =
          await Promise.all([import("@zxing/browser"), import("@zxing/library")]);
        if (cancelled || finished) return;
        const hints = new Map();
        hints.set(DecodeHintType.POSSIBLE_FORMATS, [
          BarcodeFormat.EAN_13,
          BarcodeFormat.EAN_8,
          BarcodeFormat.UPC_A,
          BarcodeFormat.UPC_E,
          BarcodeFormat.CODE_128,
        ]);
        hints.set(DecodeHintType.TRY_HARDER, true);
        const reader = new BrowserMultiFormatReader(hints, {
          delayBetweenScanAttempts: 150,
        });
        zxingControls = await reader.decodeFromStream(
          media,
          video,
          (result) => {
            if (result) {
              succeed(result.getText());
            } else if (continuous) {
              guard.noteFrame([], Date.now());
            }
          },
        );
        if (cancelled || finished) stopAll();
      } catch {
        if (!cancelled && !finished) setState("cameraFailed");
      }
    };

    void start();
    return () => {
      cancelled = true;
      stopAll();
    };
  }, [open, paused, continuous]);

  if (!open) return null;

  const b = t.barcode;
  const errorMessage =
    state === "permissionDenied"
      ? b.permissionDenied
      : state === "noCamera"
        ? b.noCamera
        : state === "insecureContext"
          ? b.insecureContext
          : state === "cameraFailed"
            ? b.cameraFailed
            : null;

  return (
    <div
      className="fixed inset-0 z-[60]"
      role="dialog"
      aria-modal="true"
      aria-label={continuous ? b.scanCartTitle : b.scanTitle}
    >
      <button
        type="button"
        aria-label="Close"
        onClick={onClose}
        className="absolute inset-0 cursor-default bg-black/50"
      />
      <div className="absolute inset-x-3 top-[3vh] mx-auto flex max-h-[94dvh] max-w-lg flex-col overflow-y-auto rounded-[1.75rem] bg-background shadow-2xl">
        <div className="flex items-center justify-between gap-2 px-4 pb-1 pt-4">
          <h2 className="flex min-w-0 items-center gap-3 text-base font-extrabold">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-950 to-brand-600 text-white shadow-md shadow-brand-950/20">
              <ScanBarcode className="size-5" aria-hidden="true" />
            </span>
            <span className="truncate">
              {continuous ? b.scanCartTitle : b.scanTitle}
            </span>
          </h2>
          <Button
            type="button"
            variant={continuous ? "default" : "secondary"}
            className={`h-10 shrink-0 rounded-full px-5 font-extrabold ${
              continuous
                ? "bg-gradient-to-r from-brand-950 to-brand-600 shadow-md shadow-brand-950/20 hover:from-brand-900 hover:to-brand-700"
                : ""
            }`}
            onClick={onClose}
          >
            {continuous ? b.scanDone : t.common.cancel}
          </Button>
        </div>
        <div className="space-y-3 px-4 py-4">
          <div className="relative overflow-hidden rounded-3xl bg-black ring-1 ring-black/20">
            <video
              ref={videoRef}
              className="aspect-[4/3] w-full object-cover"
              muted
              playsInline
              autoPlay
            />
            {state === "scanning" ? (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-7 top-1/2 h-28 -translate-y-1/2"
              >
                <span className="absolute left-0 top-0 size-7 rounded-tl-2xl border-l-[3px] border-t-[3px] border-white drop-shadow" />
                <span className="absolute right-0 top-0 size-7 rounded-tr-2xl border-r-[3px] border-t-[3px] border-white drop-shadow" />
                <span className="absolute bottom-0 left-0 size-7 rounded-bl-2xl border-b-[3px] border-l-[3px] border-white drop-shadow" />
                <span className="absolute bottom-0 right-0 size-7 rounded-br-2xl border-b-[3px] border-r-[3px] border-white drop-shadow" />
                <span className="absolute inset-x-3 top-1/2 h-0.5 -translate-y-1/2 animate-pulse rounded-full bg-teal-300/90 shadow-[0_0_12px_rgb(94_234_212/0.9)]" />
              </div>
            ) : null}
            {state === "starting" ? (
              <p className="absolute inset-0 flex items-center justify-center text-sm text-white">
                {b.startingCamera}
              </p>
            ) : null}
            {continuous && feedback ? (
              <p
                key={feedback.id}
                role="status"
                className={`absolute inset-x-3 bottom-3 flex items-center gap-2.5 rounded-full py-2 pl-2 pr-4 text-sm font-bold text-white shadow-xl ${
                  feedback.kind === "success"
                    ? "bg-emerald-600/95"
                    : "bg-red-600/95"
                }`}
              >
                <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-white/20">
                  {feedback.kind === "success" ? (
                    <Check className="size-4" aria-hidden="true" />
                  ) : (
                    <CircleAlert className="size-4" aria-hidden="true" />
                  )}
                </span>
                <span className="min-w-0">{feedback.text}</span>
              </p>
            ) : null}
          </div>
          {errorMessage ? (
            <div
              role="alert"
              className="flex gap-2.5 rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-sm leading-relaxed text-destructive"
            >
              <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <p>{errorMessage}</p>
            </div>
          ) : (
            <p className="text-center text-sm font-medium leading-relaxed text-muted-foreground">
              {continuous ? b.scanCartHint : b.scanHint}
            </p>
          )}
          {footer}
          {continuous && footer ? (
            <p className="-mt-1 text-center text-xs font-medium text-muted-foreground">
              {b.scanUnitOnly}
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}
