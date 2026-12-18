"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell,
  CalendarClock,
  ClipboardPlus,
  HandCoins,
  Package,
  TriangleAlert,
} from "lucide-react";
import { useLanguage } from "@/lib/i18n/language-context";
import { formatBDT } from "@/lib/money";
import type {
  HeaderNotification,
  NotificationKind,
} from "@/lib/notifications";
import { getHeaderNotifications } from "@/lib/server/notification-actions";
import { cn } from "@/lib/utils";

const KIND_ICON: Record<NotificationKind, typeof Bell> = {
  lowStock: Package,
  expiry: TriangleAlert,
  dues: HandCoins,
  refills: ClipboardPlus,
  appointments: CalendarClock,
  subscription: TriangleAlert,
};

/**
 * Notification bell beside the profile (owner request
 * 2026-12-17). Alerts load from the server action on mount, on
 * every page change, and again when the panel opens — the header
 * survives navigation, so without the refetch a fixed problem
 * would keep its badge until a full refresh. The badge counts
 * active alert kinds (no read/unread store — an alert clears
 * itself when the problem is fixed). Tap opens a small panel;
 * each row links to its page.
 */
export function NotificationBell({
  initialAlerts,
}: {
  /** Sample alerts for screenshot harnesses; skips the fetch. */
  initialAlerts?: HeaderNotification[];
} = {}) {
  const { t, locale } = useLanguage();
  const pathname = usePathname();
  const [alerts, setAlerts] = useState<HeaderNotification[]>(
    initialAlerts ?? [],
  );
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const refresh = useCallback(() => {
    if (initialAlerts) return;
    getHeaderNotifications()
      .then(setAlerts)
      .catch(() => {
        /* offline or signed out — bell just stays quiet */
      });
  }, [initialAlerts]);

  // Mount + every navigation: fixing a problem on its page and
  // moving on must clear that alert without a full refresh.
  useEffect(() => {
    refresh();
  }, [refresh, pathname]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const label = (alert: HeaderNotification): string => {
    const template = {
      lowStock: t.common.notifLowStock,
      expiry: t.common.notifExpiry,
      dues: t.common.notifDues,
      refills: t.common.notifRefills,
      appointments: t.common.notifAppointments,
      subscription: t.common.notifSubscription,
    }[alert.kind];
    return template
      .replace("{n}", String(alert.count))
      .replace("{amount}", formatBDT(alert.amount ?? 0, locale));
  };

  return (
    <div ref={rootRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => {
          // Opening the panel shows the freshest counts, even if
          // the problem was fixed on this same page.
          if (!open) refresh();
          setOpen((current) => !current);
        }}
        aria-label={t.common.notifications}
        aria-expanded={open}
        className="relative flex size-9 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
      >
        <Bell className="size-5" aria-hidden="true" />
        {alerts.length > 0 ? (
          <span className="absolute -right-0.5 -top-0.5 flex min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold leading-4 text-white">
            {alerts.length}
          </span>
        ) : null}
      </button>

      {open ? (
        <div className="absolute right-0 top-full z-40 mt-2 w-72 max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-2xl border bg-background shadow-lg">
          <p className="border-b px-4 py-2.5 text-sm font-semibold">
            {t.common.notifications}
          </p>
          {alerts.length === 0 ? (
            <p className="px-4 py-4 text-sm text-muted-foreground">
              {t.common.noNotifications}
            </p>
          ) : (
            <ul className="max-h-[70vh] overflow-y-auto py-1">
              {alerts.map((alert) => {
                const Icon = KIND_ICON[alert.kind];
                return (
                  <li key={alert.kind}>
                    <Link
                      href={alert.href}
                      onClick={() => setOpen(false)}
                      className={cn(
                        "flex items-center gap-3 px-4 py-2.5 text-sm transition-colors hover:bg-muted",
                      )}
                    >
                      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700 dark:bg-brand-950 dark:text-brand-300">
                        <Icon className="size-4" aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1 leading-snug">
                        {label(alert)}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  );
}
