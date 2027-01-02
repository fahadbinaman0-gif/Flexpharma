"use client";

import { Grid2x2, Layers, Minus, Plus } from "lucide-react";
import { useLanguage } from "@/lib/i18n/language-context";
import type { ScanQtyMode } from "@/lib/pos-scan";

/**
 * Shared Strip/Pieces quantity mode for both POS scans
 * (owner 2027-01-01): barcode scan had it, photo scan did
 * not — same control, same session state, so "1 strip" or
 * "5 pcs kete" means the same whichever scan he uses.
 * Premium polish same day: segmented navy pill with icons,
 * big tap targets, tidy stepper + chips. Clean, not glassy.
 */
export function ScanQtyModeControl({
  mode,
  piecesStr,
  onModeChange,
  onPiecesChange,
}: {
  mode: ScanQtyMode;
  piecesStr: string;
  onModeChange: (mode: ScanQtyMode) => void;
  onPiecesChange: (value: string) => void;
}) {
  const { t } = useLanguage();
  return (
    <div className="space-y-2.5">
      <div
        className="grid grid-cols-2 gap-1 rounded-2xl border border-brand-100 bg-brand-50 p-1 dark:border-brand-900 dark:bg-brand-950"
        role="group"
        aria-label={t.barcode.scanCartTitle}
      >
        {(
          [
            ["strip", t.barcode.modeStrip, Layers],
            ["pieces", t.barcode.modePieces, Grid2x2],
          ] as const
        ).map(([value, label, Icon]) => (
          <button
            key={value}
            type="button"
            aria-pressed={mode === value}
            onClick={() => onModeChange(value)}
            className={`flex h-12 min-w-0 items-center justify-center gap-2 rounded-xl px-2 text-sm font-extrabold transition-all ${
              mode === value
                ? "bg-gradient-to-r from-brand-950 to-brand-700 text-white shadow-md shadow-brand-950/20 dark:from-brand-700 dark:to-brand-600"
                : "text-brand-900/60 dark:text-brand-200/70"
            }`}
          >
            <Icon className="size-5 shrink-0" aria-hidden="true" />
            <span className="truncate">{label}</span>
          </button>
        ))}
      </div>
      {mode === "pieces" ? (
        <div className="space-y-2.5 rounded-2xl border bg-card p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="min-w-0 text-sm font-bold">
              {t.barcode.piecesPerScan}
            </span>
            <span className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                aria-label={t.pos.decreaseQty}
                onClick={() =>
                  onPiecesChange(
                    String(Math.max(1, (Number(piecesStr) || 1) - 1)),
                  )
                }
                className="flex size-11 items-center justify-center rounded-xl border border-brand-200 bg-background text-brand-800 active:bg-brand-50 dark:border-brand-900 dark:text-brand-200"
              >
                <Minus className="size-5" aria-hidden="true" />
              </button>
              <input
                value={piecesStr}
                onChange={(event) =>
                  onPiecesChange(
                    event.target.value.replace(/[^0-9]/g, "").slice(0, 3),
                  )
                }
                onBlur={() => {
                  if (!Number(piecesStr)) onPiecesChange("1");
                }}
                inputMode="numeric"
                aria-label={t.barcode.piecesPerScan}
                className="h-11 w-[4.5rem] min-w-0 rounded-xl border border-brand-200 bg-brand-50/60 text-center text-xl font-extrabold text-brand-950 outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:border-brand-900 dark:bg-brand-950 dark:text-white"
              />
              <button
                type="button"
                aria-label={t.pos.increaseQty}
                onClick={() =>
                  onPiecesChange(
                    String(Math.min(999, (Number(piecesStr) || 0) + 1)),
                  )
                }
                className="flex size-11 items-center justify-center rounded-xl bg-brand-700 text-white shadow-sm active:bg-brand-800"
              >
                <Plus className="size-5" aria-hidden="true" />
              </button>
            </span>
          </div>
          <div className="flex gap-1.5">
            {[1, 5, 7, 10].map((count) => (
              <button
                key={count}
                type="button"
                aria-pressed={piecesStr === String(count)}
                onClick={() => onPiecesChange(String(count))}
                className={`h-10 flex-1 rounded-full border text-sm font-extrabold transition-colors ${
                  piecesStr === String(count)
                    ? "border-brand-700 bg-brand-700 text-white shadow-sm"
                    : "border-border bg-background text-muted-foreground"
                }`}
              >
                {count}
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
