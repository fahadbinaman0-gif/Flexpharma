"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera, ImageUp, Loader2, Plus, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/lib/i18n/language-context";
import { setPendingInvoicePages } from "@/lib/invoice-scan-handoff";

/**
 * Purchases -> Scan invoice (owner 2027-01-01): clicking opens
 * the camera right here instead of navigating to another page
 * first. Capture up to 4 pages, then hand the photos to the
 * existing /purchases/scan review (same-tab in-memory handoff;
 * the route still works as a deep link with its own capture).
 * Camera denied/unavailable falls back to photo upload.
 */
const MAX_PAGES = 4;

type Page = { file: File; url: string };

export function ScanInvoiceButton() {
  const { t } = useLanguage();
  const p = t.purchases;
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pages, setPages] = useState<Page[]>([]);
  const [cameraFailed, setCameraFailed] = useState(false);
  const [starting, setStarting] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  function stopStream() {
    streamRef.current?.getTracks().forEach((tr) => tr.stop());
    streamRef.current = null;
  }

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const media = navigator.mediaDevices;
    if (!media?.getUserMedia) {
      queueMicrotask(() => {
        if (!cancelled) {
          setCameraFailed(true);
          setStarting(false);
        }
      });
      return () => {
        cancelled = true;
      };
    }
    media
      .getUserMedia({ video: { facingMode: "environment" }, audio: false })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((tr) => tr.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play().catch(() => {});
        }
        setStarting(false);
      })
      .catch(() => {
        if (!cancelled) {
          setCameraFailed(true);
          setStarting(false);
        }
      });
    return () => {
      cancelled = true;
      stopStream();
    };
  }, [open]);

  // Re-attach stream if the video element remounts.
  useEffect(() => {
    const video = videoRef.current;
    const stream = streamRef.current;
    if (open && video && stream && video.srcObject !== stream) {
      video.srcObject = stream;
      void video.play().catch(() => {});
    }
  }, [open, pages.length]);

  function close() {
    stopStream();
    pages.forEach((pg) => URL.revokeObjectURL(pg.url));
    setPages([]);
    setOpen(false);
  }

  function addFiles(files: File[]) {
    setPages((prev) => {
      const room = MAX_PAGES - prev.length;
      const next = files.slice(0, room).map((file) => ({
        file,
        url: URL.createObjectURL(file),
      }));
      return [...prev, ...next];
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
    canvas.toBlob(
      (blob) => {
        if (blob) {
          addFiles([new File([blob], "invoice.jpg", { type: "image/jpeg" })]);
        } else {
          fileRef.current?.click();
        }
      },
      "image/jpeg",
      0.92,
    );
  }

  function readInvoice() {
    if (!pages.length) return;
    setPendingInvoicePages(pages.map((pg) => pg.file));
    stopStream();
    setOpen(false);
    router.push("/purchases/scan");
  }

  return (
    <>
      <Button type="button" variant="secondary" onClick={() => { setCameraFailed(false); setStarting(true); setOpen(true); }}>
        <Camera className="size-4" aria-hidden="true" /> {p.scanInvoice}
      </Button>
      {open ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={p.scanInvoiceTitle}
        >
          <div className="flex max-h-[92dvh] w-full max-w-lg flex-col gap-3 overflow-y-auto rounded-t-3xl bg-background p-4 shadow-xl sm:rounded-3xl">
            <div className="flex min-w-0 items-center justify-between gap-2">
              <h3 className="min-w-0 truncate text-base font-semibold">
                {p.scanInvoiceTitle}
              </h3>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="shrink-0"
                onClick={close}
                aria-label={p.scanCancel}
              >
                <X className="size-5" aria-hidden="true" />
              </Button>
            </div>

            {cameraFailed ? (
              <p className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
                {p.scanCameraDenied}
              </p>
            ) : (
              <div className="relative overflow-hidden rounded-2xl bg-black">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="aspect-[4/3] w-full object-cover"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-4 rounded-xl border-2 border-white/70"
                />
                {starting ? (
                  <div className="absolute inset-0 flex items-center justify-center text-white">
                    <Loader2 className="size-6 animate-spin" aria-hidden="true" />
                  </div>
                ) : null}
              </div>
            )}

            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              capture="environment"
              multiple
              className="hidden"
              onChange={(e) => {
                addFiles([...(e.target.files ?? [])]);
                e.target.value = "";
              }}
            />

            {pages.length ? (
              <div className="flex flex-wrap gap-2">
                {pages.map((pg, i) => (
                  <div key={pg.url} className="relative">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={pg.url}
                      alt={p.scanPages.replace("{n}", String(i + 1))}
                      className="h-20 w-16 rounded-xl border object-cover"
                    />
                    <button
                      type="button"
                      aria-label={p.scanRemove}
                      className="absolute -right-1.5 -top-1.5 flex size-6 items-center justify-center rounded-full bg-destructive text-white shadow"
                      onClick={() => {
                        URL.revokeObjectURL(pg.url);
                        setPages(pages.filter((_, j) => j !== i));
                      }}
                    >
                      <Trash2 className="size-3.5" aria-hidden="true" />
                    </button>
                  </div>
                ))}
                <p className="w-full text-xs text-muted-foreground">
                  {p.scanPages.replace("{n}", String(pages.length))}
                </p>
              </div>
            ) : null}

            <div className="grid grid-cols-2 gap-2">
              {!cameraFailed && pages.length < MAX_PAGES ? (
                <Button type="button" className="h-12 min-w-0" onClick={capture}>
                  <Camera className="size-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">
                    {pages.length ? p.scanAddPage : p.scanTakePhoto}
                  </span>
                </Button>
              ) : null}
              {pages.length < MAX_PAGES ? (
                <Button
                  type="button"
                  variant="secondary"
                  className="h-12 min-w-0"
                  onClick={() => fileRef.current?.click()}
                >
                  <ImageUp className="size-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{p.scanUploadPhoto}</span>
                </Button>
              ) : null}
              <Button
                type="button"
                className="col-span-2 h-12 min-w-0"
                disabled={!pages.length}
                onClick={readInvoice}
              >
                <Plus className="size-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{p.scanReadInvoice}</span>
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
