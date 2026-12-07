"use client";

import { useSyncExternalStore } from "react";
import { WifiOff } from "lucide-react";
import { useLanguage } from "@/lib/i18n/language-context";

// A slim amber banner at the very top of the page while the device
// is offline. It renders nothing while online, so it never shifts
// the layout for a connected user. The online state lives in a tiny
// external store (useSyncExternalStore) instead of state set inside
// an effect, so there is no hydration mismatch and no
// setState-in-effect.
function subscribe(onStoreChange: () => void) {
  window.addEventListener("online", onStoreChange);
  window.addEventListener("offline", onStoreChange);
  return () => {
    window.removeEventListener("online", onStoreChange);
    window.removeEventListener("offline", onStoreChange);
  };
}

function getSnapshot() {
  return typeof navigator === "undefined" ? true : navigator.onLine;
}

function getServerSnapshot() {
  return true;
}

export function OfflineBanner() {
  const isOnline = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot,
  );
  const { t } = useLanguage();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="flex items-center justify-center gap-2 bg-amber-500 px-4 py-2 text-center text-sm font-medium text-white"
    >
      <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>{t.common.offlineBanner}</span>
    </div>
  );
}
