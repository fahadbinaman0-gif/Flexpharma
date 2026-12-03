"use client";

import { useState, type ReactNode } from "react";
import { Sidebar } from "@/components/layout/sidebar";
import { TopBar } from "@/components/layout/topbar";
import type { Permission } from "@/lib/server/permissions";

/**
 * App shell: fixed sidebar on desktop, slide-over drawer on mobile,
 * sticky top bar, and a centred content column.
 */
export function AppShell({
  children,
  userEmail,
  pharmacyName,
  avatarUrl,
  allowedPermissions,
}: {
  children: ReactNode;
  userEmail?: string | null;
  pharmacyName?: string | null;
  /** Signed-in user's profile photo (My account), shown in the top bar. */
  avatarUrl?: string | null;
  allowedPermissions?: Permission[];
}) {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="flex min-h-screen bg-muted/40">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-screen w-72 shrink-0 border-r bg-background print:hidden lg:block">
        <Sidebar allowedPermissions={allowedPermissions} />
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
            pharmacyName={pharmacyName}
            avatarUrl={avatarUrl}
          />
        </div>
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 print:max-w-none print:px-0 print:py-0 sm:px-6">
          {children}
        </main>
        <footer className="border-t bg-background px-4 py-4 text-center text-xs text-muted-foreground print:hidden sm:px-6">
          Flexpharma — Manage Your Pharmacy. Simplify Your Business.
        </footer>
      </div>
    </div>
  );
}
