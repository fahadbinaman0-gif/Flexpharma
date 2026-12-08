"use client";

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
 */
export function ConnectionBadge() {
  const isOnline = useOnlineStatus();
  const { t } = useLanguage();

  return (
    <span
      role="status"
      aria-label={isOnline ? t.common.online : t.common.offline}
      className={cn(
        "flex items-center gap-2 rounded-full py-1.5 pl-1.5 pr-3 text-sm font-medium text-white transition-colors",
        isOnline ? "bg-green-600" : "bg-red-600",
      )}
    >
      <span
        className="size-6 shrink-0 rounded-full bg-white"
        aria-hidden="true"
      />
      {isOnline ? t.common.online : t.common.offline}
    </span>
  );
}
