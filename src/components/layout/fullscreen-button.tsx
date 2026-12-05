"use client";

import { Maximize, Minimize } from "lucide-react";
import { useLanguage } from "@/lib/i18n/language-context";

/**
 * Full-screen toggle for the header. Uses the browser's Fullscreen
 * API on the whole page (documentElement): the button only flips
 * the state — the app shell listens to `fullscreenchange` and hides
 * the sidebar while full screen is on, so exiting (button or Esc)
 * brings it back. Guarded: requestFullscreen is missing in some
 * embedded browsers, and it rejects when the browser refuses — in
 * both cases the button simply does nothing.
 */
export function FullscreenButton({
  isFullscreen,
  onToggle,
}: {
  isFullscreen: boolean;
  onToggle: () => void;
}) {
  const { t } = useLanguage();
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={isFullscreen ? t.common.exitFullscreen : t.common.fullscreen}
      title={isFullscreen ? t.common.exitFullscreen : t.common.fullscreen}
      aria-pressed={isFullscreen}
      className="shrink-0 rounded-md p-1.5 text-muted-foreground hover:bg-muted sm:p-2"
    >
      {isFullscreen ? (
        <Minimize className="size-5" aria-hidden="true" />
      ) : (
        <Maximize className="size-5" aria-hidden="true" />
      )}
    </button>
  );
}
