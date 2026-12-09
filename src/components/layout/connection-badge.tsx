"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/lib/i18n/language-context";
import { useOnlineStatus } from "@/lib/offline/sync";

/**
 * Online/offline status badge (top bar, user 2026-12-08): a pill like
 * the sample he sent — a white knob on the left, the word on the
 * right, green while online, red while offline. It reads the same
 * useOnlineStatus store as the offline banner and the POS sync, so
 * the three never disagree. The server snapshot is online, so the
 * first paint says Online and the browser corrects it on hydration
 * when the device is really offline.
 *
 * Removed once the same morning (2026-12-08) on a misreading of
 * the user's "ager style e dew" — he never asked to remove it, so
 * it is back. The top bar still fits his ~640px phone because the
 * profile name now hides below md.
 *
 * Update (user, 2026-12-08 evening): PC keeps the pill, only
 * slightly smaller (text-xs, size-5 knob); on phones it is just a
 * medium dot (size-3.5, green/red, no text, no knob) and tapping
 * it shows a tooltip with the word Online/Offline. The tooltip
 * closes on a second tap, a tap elsewhere, or Escape.
 */
export function ConnectionBadge() {
  const isOnline = useOnlineStatus();
  const { t } = useLanguage();
  const [showTip, setShowTip] = useState(false);
  const word = isOnline ? t.common.online : t.common.offline;

  return (
    <span
      role="status"
      aria-label={word}
      className="relative inline-flex items-center"
    >
      {/* PC: the pill as before, only slightly smaller. */}
      <span
        className={cn(
          "hidden items-center gap-1.5 rounded-full py-1 pl-1 pr-2.5 text-xs font-medium text-white transition-colors md:flex",
          isOnline ? "bg-green-600" : "bg-red-600",
        )}
      >
        <span
          className="size-5 shrink-0 rounded-full bg-white"
          aria-hidden="true"
        />
        {word}
      </span>

      {/* Phones: only a medium dot; tap it for a tooltip. */}
      <span className="md:hidden">
        <button
          type="button"
          aria-label={word}
          aria-expanded={showTip}
          onClick={() => setShowTip((open) => !open)}
          onKeyDown={(event) => {
            if (event.key === "Escape") setShowTip(false);
          }}
          className="flex size-8 items-center justify-center rounded-full"
        >
          <span
            className={cn(
              "size-3.5 shrink-0 rounded-full",
              isOnline ? "bg-green-600" : "bg-red-600",
            )}
            aria-hidden="true"
          />
        </button>
        {showTip ? (
          <>
            <button
              type="button"
              tabIndex={-1}
              aria-hidden="true"
              onClick={() => setShowTip(false)}
              className="fixed inset-0 z-40 cursor-default"
            />
            <span
              role="tooltip"
              className="absolute right-0 top-full z-50 mt-2 whitespace-nowrap rounded-md bg-foreground px-2 py-1 text-xs font-medium text-background shadow-lg"
            >
              {word}
            </span>
          </>
        ) : null}
      </span>
    </span>
  );
}
