"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Sidebar } from "@/components/layout/sidebar";
import { TopBar } from "@/components/layout/topbar";
import { ConnectionBadge } from "@/components/layout/connection-badge";
import { cn } from "@/lib/utils";
import type { Permission } from "@/lib/server/permissions";

/**
 * App shell: fixed sidebar on desktop, slide-over drawer on mobile,
 * sticky top bar, and a centred content column. Full screen (the
 * header button) auto-collapses the sidebar to an icon rail — the
 * `fullscreenchange` listener keeps the button honest when the user
 * leaves with Esc instead of the button.
 */
export function AppShell({
  children,
  userEmail,
  avatarUrl,
  allowedPermissions,
}: {
  children: ReactNode;
  userEmail?: string | null;
  /** Signed-in user's profile photo (My account), shown in the top bar. */
  avatarUrl?: string | null;
  allowedPermissions?: Permission[];
}) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    // The browser fires this when full screen actually changes —
    // including when the user leaves with Esc instead of the button.
    // Full screen auto-collapses the sidebar to an icon rail (user,
    // 2026-12-04) and brings the full menu back on exit. The toggle
    // at the bottom of the sidebar still works in either mode; the
    // next full-screen change re-syncs it.
    const onChange = () => {
      const full = Boolean(document.fullscreenElement);
      setIsFullscreen(full);
      setCollapsed(full);
    };
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  const toggleFullscreen = () => {
    // Guarded: requestFullscreen is missing in some embedded
    // browsers and rejects when the browser refuses — either way
    // the button just does nothing instead of crashing the page.
    void (async () => {
      try {
        if (document.fullscreenElement) {
          await document.exitFullscreen();
        } else {
          await document.documentElement.requestFullscreen();
        }
      } catch {
        /* fullscreen unavailable here */
      }
    })();
  };

  return (
    <div className="flex min-h-screen bg-muted/40">
      {/* Desktop sidebar — an icon rail while collapsed. */}
      <aside
        className={cn(
          "sticky top-0 hidden h-screen shrink-0 border-r bg-background print:hidden lg:block",
          collapsed ? "w-[72px]" : "w-72",
        )}
      >
        <Sidebar
          collapsed={collapsed}
          onToggleCollapse={() => setCollapsed((current) => !current)}
          allowedPermissions={allowedPermissions}
        />
      </aside>

      {/* Mobile drawer */}
      {mobileOpen ? (
        <div
          className="fixed inset-0 z-50 print:hidden lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation"
        >
          <button
            type="button"
            aria-label="Close menu"
            onClick={() => setMobileOpen(false)}
            className="absolute inset-0 cursor-default bg-black/40"
          />
          <aside className="absolute inset-y-0 left-0 w-72 max-w-[85vw] border-r bg-background shadow-lg">
            <Sidebar
              onClose={() => setMobileOpen(false)}
              allowedPermissions={allowedPermissions}
            />
          </aside>
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="sticky top-0 z-30 print:hidden">
          <TopBar
            onMenuClick={() => setMobileOpen(true)}
            userEmail={userEmail}
            avatarUrl={avatarUrl}
            isFullscreen={isFullscreen}
            onFullscreenToggle={toggleFullscreen}
            allowedPermissions={allowedPermissions}
          />
        </div>
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-6 pt-4 print:max-w-none print:px-0 print:py-0 sm:px-6">
          {/* Online/offline pill top-left of the page, above the
              title (owner marked this spot, 2026-12-16). Same slim
              row on every page; never printed. */}
          <div className="mb-3 flex print:hidden">
            <ConnectionBadge />
          </div>
          {children}
        </main>
        <footer className="border-t bg-background px-4 py-4 text-center text-xs text-muted-foreground print:hidden sm:px-6">
          Flexpharma — Manage Your Pharmacy. Simplify Your Business.
        </footer>
      </div>
    </div>
  );
}
