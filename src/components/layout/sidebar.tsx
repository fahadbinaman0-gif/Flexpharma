"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Cross, X } from "lucide-react";
import { NAV_ITEMS } from "@/lib/navigation";
import { useLanguage } from "@/lib/i18n/language-context";
import { cn } from "@/lib/utils";

function Brand({ onNavigate }: { onNavigate?: () => void }) {
  const { t } = useLanguage();
  return (
    <Link href="/dashboard" onClick={onNavigate} className="flex items-center gap-2.5 px-2 py-1">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground">
        <Cross className="size-5" aria-hidden="true" />
      </span>
      <span className="flex min-w-0 flex-col leading-tight">
        <span className="truncate text-[15px] font-bold tracking-tight">
          {t.appName}
        </span>
        <span className="truncate text-[11px] text-muted-foreground">
          {t.tagline}
        </span>
      </span>
    </Link>
  );
}

function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const { t } = useLanguage();

  return (
    <nav aria-label="Primary" className="flex flex-col gap-1 px-3">
      {NAV_ITEMS.map((item) => {
        const active =
          pathname === item.href || pathname.startsWith(`${item.href}/`);
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium transition-colors",
              active
                ? "bg-brand-100 text-brand-900"
                : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            <Icon className="size-4 shrink-0" aria-hidden="true" />
            <span className="flex-1">{t.nav[item.labelKey]}</span>
            <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">
              {t.common.phaseLabel} {item.phase}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}

export function Sidebar({ onClose }: { onClose?: () => void }) {
  return (
    <div className="flex h-full flex-col gap-4 bg-background py-4">
      <div className="flex items-center justify-between px-3">
        <Brand onNavigate={onClose} />
        {onClose ? (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close menu"
            className="rounded-md p-2 text-muted-foreground hover:bg-muted lg:hidden"
          >
            <X className="size-5" aria-hidden="true" />
          </button>
        ) : null}
      </div>
      <NavLinks onNavigate={onClose} />
      <p className="mt-auto px-6 text-xs leading-relaxed text-muted-foreground">
        PharmacyOS BD · v0.2.0 (Phase 2)
      </p>
    </div>
  );
}
