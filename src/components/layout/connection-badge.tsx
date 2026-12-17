"use client";

import { cn } from "@/lib/utils";
import { useLanguage } from "@/lib/i18n/language-context";
import { useOnlineStatus } from "@/lib/offline/sync";

/**
 * Online/offline status badge. It reads the same useOnlineStatus
 * store as the offline banner and the POS sync, so the three never
 * disagree. The server snapshot is online, so the first paint says
 * Online and the browser corrects it on hydration when the device
 * is really offline.
 *
 * History: top-bar pill (2026-12-08, removed once the same morning
 * on a misreading of "ager style e dew", then restored); phones got
 * a dot-only version with a tap tooltip that evening; moved to the
 * left of the header 2026-12-16 so the profile circle could sit at
 * the far right. Later that day the owner marked the spot he
 * actually wants — below the header, top-left of the page content,
 * above the page title — and asked for a nicer design. So it is
 * now a slim soft-tinted pill (green tint + gently pulsing dot
 * while online, red tint while offline) rendered by the app shell
 * above every page, same pill on phone and desktop, word always
 * visible (the old phone tooltip is gone — the word is right
 * there). Offline stays clearly visible because POS sales queue
 * while offline.
 */
export function ConnectionBadge() {
  const isOnline = useOnlineStatus();
  const { t } = useLanguage();
  const word = isOnline ? t.common.online : t.common.offline;

  return (
    <span
      role="status"
      aria-label={word}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold leading-none shadow-sm transition-colors",
        isOnline
          ? "border-green-600/30 bg-green-500/10 text-green-700 dark:border-green-400/30 dark:bg-green-400/10 dark:text-green-300"
          : "border-red-600/40 bg-red-500/15 text-red-700 dark:border-red-400/40 dark:bg-red-400/15 dark:text-red-300",
      )}
    >
      <span className="relative flex size-2 shrink-0" aria-hidden="true">
        {isOnline ? (
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-green-500 opacity-60" />
        ) : null}
        <span
          className={cn(
            "relative inline-flex size-2 rounded-full",
            isOnline ? "bg-green-600 dark:bg-green-400" : "bg-red-600 dark:bg-red-400",
          )}
        />
      </span>
      {word}
    </span>
  );
}
