"use client";

import { useEffect, useRef, useState } from "react";
import { CircleAlert, ScanBarcode } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/lib/i18n/language-context";
import { acceptScannedBarcode } from "@/lib/barcode";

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

export function BarcodeScannerDialog({
  open,
  onClose,
  onDetected,
}: {
  open: boolean;
  onClose: () => void;
  onDetected: (code: string) => void;
}) {
  const { t } = useLanguage();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [state, setState] = useState<ScannerState>("starting");
  // The callback identity changes per render in parents; keep the
  // latest in a ref so the camera effect runs once per open.
  const onDetectedRef = useRef(onDetected);
  onDetectedRef.current = onDetected;

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    let stream: MediaStream | null = null;
    let rafId = 0;
    let zxingControls: { stop: () => void } | null = null;
    let finished = false;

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
            if (result) succeed(result.getText());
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
  }, [open]);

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
      aria-label={b.scanTitle}
    >
      <button
        type="button"
        aria-label="Close"
        onClick={onClose}
        className="absolute inset-0 cursor-default bg-black/50"
      />
      <div className="absolute inset-x-4 top-[8vh] mx-auto flex max-h-[85vh] max-w-lg flex-col overflow-hidden rounded-2xl bg-background shadow-[0_8px_30px_-12px_rgb(10_43_67/0.25)]">
        <div className="flex items-center justify-between gap-2 border-b px-4 py-3">
          <h2 className="flex items-center gap-2 text-base font-semibold">
            <ScanBarcode className="size-5 text-brand-700" aria-hidden="true" />
            {b.scanTitle}
          </h2>
          <Button type="button" variant="secondary" size="sm" onClick={onClose}>
            {t.common.cancel}
          </Button>
        </div>
        <div className="space-y-3 px-4 py-4">
          <div className="relative overflow-hidden rounded-xl bg-black">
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
                className="pointer-events-none absolute inset-x-8 top-1/2 h-24 -translate-y-1/2 rounded-lg border-2 border-white/80 shadow-[0_0_0_9999px_rgb(0_0_0/0.25)]"
              />
            ) : null}
            {state === "starting" ? (
              <p className="absolute inset-0 flex items-center justify-center text-sm text-white">
                {b.startingCamera}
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
            <p className="text-sm leading-relaxed text-muted-foreground">
              {b.scanHint}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
