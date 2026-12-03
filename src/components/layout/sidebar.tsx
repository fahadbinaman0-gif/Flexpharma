"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { X } from "lucide-react";
import { NAV_ITEMS } from "@/lib/navigation";
import { useLanguage } from "@/lib/i18n/language-context";
import { cn } from "@/lib/utils";

function Brand({ onNavigate }: { onNavigate?: () => void }) {
  const { t } = useLanguage();
  return (
    <Link href="/dashboard" onClick={onNavigate} className="flex items-center gap-2.5 px-2 py-1">
      <Image
        src="/flexpharma-mark.png"
        alt="Flexpharma logo"
        width={36}
        height={36}
        className="size-9 shrink-0 rounded-md"
      />
      <span className="flex min-w-0 flex-col leading-tight">
        <span className="truncate text-[15px] font-bold tracking-tight">
          {t.appName}
        </span>
        <span className="text-[11px] leading-snug text-muted-foreground">
          {t.tagline}
        </span>
      </span>
    </Link>
  );
}

import type { Permission } from "@/lib/server/permissions";

function NavLinks({
  onNavigate,
  allowedPermissions,
}: {
  onNavigate?: () => void;
  allowedPermissions?: Permission[];
}) {
  const pathname = usePathname();
  const { t } = useLanguage();

  return (
    <nav aria-label="Primary" className="flex flex-col gap-1 px-3">
      {NAV_ITEMS.filter(
        (item) =>
          !item.permission ||
          !allowedPermissions ||
          allowedPermissions.includes(item.permission),
      ).map((item) => {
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
          </Link>
        );
      })}
    </nav>
  );
}

export function Sidebar({
  onClose,
  allowedPermissions,
}: {
  onClose?: () => void;
  allowedPermissions?: Permission[];
}) {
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
      <NavLinks onNavigate={onClose} allowedPermissions={allowedPermissions} />
      <p className="mt-auto px-6 text-xs leading-relaxed text-muted-foreground">
        Flexpharma · v0.2.0
      </p>
    </div>
  );
}
