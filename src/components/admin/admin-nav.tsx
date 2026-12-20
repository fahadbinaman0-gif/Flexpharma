"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CreditCard,
  LayoutDashboard,
  ScrollText,
  Settings,
  Store,
} from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Developer Panel navigation (professional top nav, owner 2026-12-19).
 *
 * Phone: one segmented bar, all five tabs visible — icon over a short
 * label, nothing cut off or hidden behind sideways scrolling.
 * Desktop: icon beside the full label. The Subscriptions tab carries
 * an amber badge with the pending-payment count when any payment is
 * waiting, so the owner sees it from every admin page.
 *
 * prefetch={true}: tab shells (incl. each tab's loading skeleton)
 * download ahead of the tap; with partial prefetching this does
 * not run the dynamic data queries early (owner 2026-12-19).
 */
const ADMIN_NAV = [
  { href: "/admin", label: "Overview", shortLabel: "Overview", icon: LayoutDashboard },
  { href: "/admin/pharmacies", label: "Pharmacies", shortLabel: "Pharmacies", icon: Store },
  { href: "/admin/subscriptions", label: "Subscriptions", shortLabel: "Plans", icon: CreditCard },
  { href: "/admin/audit", label: "Audit log", shortLabel: "Audit", icon: ScrollText },
  { href: "/admin/settings", label: "Settings", shortLabel: "Settings", icon: Settings },
] as const;

export function AdminNav({
  pendingPayments = 0,
}: {
  pendingPayments?: number;
}) {
  const pathname = usePathname();
  return (
    <div className="mx-auto max-w-6xl px-3 pb-2.5 sm:px-4">
      <nav
        aria-label="Developer Panel"
        className="grid grid-cols-5 gap-1 rounded-2xl border bg-card p-1 shadow-sm"
      >
        {ADMIN_NAV.map((item) => {
          const active =
            pathname === item.href ||
            (item.href !== "/admin" && pathname.startsWith(`${item.href}/`));
          const badge =
            item.href === "/admin/subscriptions" && pendingPayments > 0
              ? pendingPayments
              : 0;
          return (
            <Link
              key={item.href}
              href={item.href}
              prefetch={true}
              aria-current={active ? "page" : undefined}
              aria-label={
                badge > 0
                  ? `${item.label}, ${badge} pending payment${badge === 1 ? "" : "s"}`
                  : item.label
              }
              className={cn(
                "relative flex min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1.5 text-[10px] font-semibold leading-tight transition active:scale-[0.97] sm:flex-row sm:gap-1.5 sm:px-3 sm:py-2 sm:text-sm",
                active
                  ? "bg-gradient-to-b from-brand-600 to-brand-950 text-white shadow-sm"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              <span className="relative shrink-0">
                <item.icon className="size-[18px] sm:size-4" aria-hidden="true" />
                {badge > 0 ? (
                  <span
                    aria-hidden="true"
                    className="absolute -right-2.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-500 px-1 text-[10px] font-bold leading-none text-white ring-2 ring-card"
                  >
                    {badge > 99 ? "99+" : badge}
                  </span>
                ) : null}
              </span>
              <span className="max-w-full truncate sm:hidden">
                {item.shortLabel}
              </span>
              <span className="hidden truncate sm:inline">{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
