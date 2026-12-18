"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { PanelLeftClose, PanelLeftOpen, X } from "lucide-react";
import { NAV_GROUPS, NAV_ITEMS, type NavItem } from "@/lib/navigation";
import { LogoutButton } from "@/components/layout/logout-button";
import { useLanguage } from "@/lib/i18n/language-context";
import { cn } from "@/lib/utils";

function Brand({
  onNavigate,
  collapsed,
}: {
  onNavigate?: () => void;
  collapsed?: boolean;
}) {
  const { t } = useLanguage();
  return (
    <Link
      href="/dashboard"
      onClick={onNavigate}
      className={cn(
        "flex items-center gap-2.5 px-2 py-1",
        collapsed && "justify-center px-0",
      )}
    >
      <Image
        src="/flexpharma-mark.png"
        alt="Flexpharma logo"
        width={36}
        height={36}
        className="size-9 max-w-none shrink-0 rounded-md object-contain"
      />
      {collapsed ? null : (
        <span className="flex min-w-0 flex-col leading-tight">
          <span className="truncate text-[15px] font-bold tracking-tight">
            {t.appName}
          </span>
          <span className="text-[11px] leading-snug text-muted-foreground">
            {t.tagline}
          </span>
        </span>
      )}
    </Link>
  );
}

import type { Permission } from "@/lib/server/permissions";

function NavLinks({
  onNavigate,
  allowedPermissions,
  collapsed,
}: {
  onNavigate?: () => void;
  allowedPermissions?: Permission[];
  /** Icon rail: the label text hides and the link shows a tooltip. */
  collapsed?: boolean;
}) {
  const pathname = usePathname();
  const { t } = useLanguage();

  const visible = NAV_ITEMS.filter(
    (item) =>
      !item.permission ||
      !allowedPermissions ||
      allowedPermissions.includes(item.permission),
  );

  const renderItem = (item: NavItem) => {
    // Longest match wins: /pos/shifts also starts with /pos, but
    // only the Shift entry should light up there.
    const matches = (href: string) =>
      pathname === href || pathname.startsWith(`${href}/`);
    const active =
      matches(item.href) &&
      !visible.some(
        (other) =>
          other.href.length > item.href.length && matches(other.href),
      );
    const Icon = item.icon;
    return (
      <Link
        key={item.href}
        href={item.href}
        onClick={onNavigate}
        aria-current={active ? "page" : undefined}
        // The title is the only label in the collapsed rail.
        title={collapsed ? t.nav[item.labelKey] : undefined}
        className={cn(
          "flex items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium transition-colors",
          collapsed && "justify-center px-0",
          active
            ? "bg-brand-100 text-brand-900 dark:text-brand-300"
            : "text-muted-foreground hover:bg-muted hover:text-foreground",
        )}
      >
        <Icon className="size-4 shrink-0" aria-hidden="true" />
        {collapsed ? null : (
          <span className="flex-1">{t.nav[item.labelKey]}</span>
        )}
      </Link>
    );
  };

  return (
    <nav aria-label="Primary" className="flex flex-col gap-1 px-3">
      {/* Ungrouped items (Dashboard) sit above the sections. */}
      {visible.filter((item) => !item.group).map(renderItem)}
      {NAV_GROUPS.map((group) => {
        const items = visible.filter((item) => item.group === group);
        // A heading shows only when the role can see something in it.
        if (items.length === 0) return null;
        return (
          <div key={group} className="flex flex-col gap-1">
            {collapsed ? (
              // Icon rail: no room for the word, so the section
              // break is a divider line (name kept for screen
              // readers and hover).
              <div
                role="separator"
                aria-label={t.navGroups[group]}
                title={t.navGroups[group]}
                className="mx-2 my-2 border-t"
              />
            ) : (
              <p className="px-3 pb-1 pt-4 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                {t.navGroups[group]}
              </p>
            )}
            {items.map(renderItem)}
          </div>
        );
      })}
    </nav>
  );
}

export function Sidebar({
  onClose,
  allowedPermissions,
  collapsed,
  onToggleCollapse,
}: {
  onClose?: () => void;
  allowedPermissions?: Permission[];
  /** Icon rail on desktop: icons only, no label text. */
  collapsed?: boolean;
  /** Bottom toggle (desktop only): expands the rail back to the
   * full menu with text. The mobile drawer never collapses. */
  onToggleCollapse?: () => void;
}) {
  const { t } = useLanguage();
  return (
    <div className="flex h-full flex-col gap-4 bg-background py-4">
      <div className="flex items-center justify-between px-3">
        <Brand onNavigate={onClose} collapsed={collapsed} />
        {onClose ? (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close menu"
            className="rounded-lg p-2 text-muted-foreground hover:bg-brand-50 hover:text-brand-800 lg:hidden"
          >
            <X className="size-5" aria-hidden="true" />
          </button>
        ) : null}
      </div>
      {/*
        The nav is the only part that scrolls: on a short laptop
        screen the list (Dashboard … Branches, Settings) is taller
        than the viewport, and without this the bottom items could
        never be reached. The brand stays pinned on top and the
        version line stays pinned at the bottom.
      */}
      <div className="min-h-0 flex-1 overflow-y-auto">
        <NavLinks
          onNavigate={onClose}
          allowedPermissions={allowedPermissions}
          collapsed={collapsed}
        />
      </div>
      {/*
        Log out lives here for Manager and Staff (user, 2026-12-08)
        — they cannot open Settings, where the Owner signs out, so
        without this they would have no way out at all. Owners never
        see it here; their sign-out is in Settings. No permission list
        means show it: logging out must always be reachable.
      */}
      {!allowedPermissions?.includes("settings.manage") ? (
        <div className={collapsed ? "flex justify-center px-2" : "px-3"}>
          <LogoutButton
            showLabel={!collapsed}
            className={cn(
              "gap-3 rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground",
              collapsed ? "p-2.5" : "w-full px-3 py-2.5",
            )}
          />
        </div>
      ) : null}
      {collapsed ? null : (
        <p className="px-6 text-xs leading-relaxed text-muted-foreground">
          Flexpharma · v0.2.0
        </p>
      )}
      {onToggleCollapse ? (
        <div className={collapsed ? "flex justify-center px-2" : "px-3"}>
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={
              collapsed ? t.common.expandSidebar : t.common.collapseSidebar
            }
            title={
              collapsed ? t.common.expandSidebar : t.common.collapseSidebar
            }
            className={cn(
              "flex items-center gap-3 rounded-md text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground",
              collapsed ? "p-2.5" : "w-full px-3 py-2.5",
            )}
          >
            {collapsed ? (
              <PanelLeftOpen className="size-4 shrink-0" aria-hidden="true" />
            ) : (
              <PanelLeftClose
                className="size-4 shrink-0"
                aria-hidden="true"
              />
            )}
            {collapsed ? null : <span>{t.common.collapseSidebar}</span>}
          </button>
        </div>
      ) : null}
    </div>
  );
}
