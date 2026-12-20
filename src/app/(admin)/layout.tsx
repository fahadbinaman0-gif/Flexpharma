import { Suspense } from "react";
import { connection } from "next/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LogOut, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { developerLogoutAction } from "@/lib/server/developer-login";
import { AdminNav } from "@/components/admin/admin-nav";
import { AccountMenu } from "@/components/layout/account-menu";
import { AuthError } from "@/lib/server/membership";
import {
  listSubscriptionPayments,
  requirePlatformAdmin,
} from "@/lib/server/platform-admin";

/**
 * Developer Panel layout guard (Step 1 — access control only).
 *
 * - Not signed in      → /login (the proxy already does this, re-checked here)
 * - Signed in, no row  → /dashboard (a pharmacy Owner is NOT a platform admin)
 * - Platform admin     → minimal admin shell
 *
 * This layout deliberately does NOT use the pharmacy AppShell: the
 * Developer Panel manages the SaaS itself, not one pharmacy, so the
 * pharmacy navigation must never appear here. Real admin navigation
 * arrives with Step 2.
 *
 * `await connection()` stops build-time static prerendering (the Cache
 * Components way): the guard reads the session cookie, so it must run
 * on every request.
 */
export const instant = false;

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await connection();
  let email: string | null = null;
  let viaDeveloperLogin = false;
  try {
    const identity = await requirePlatformAdmin();
    email = identity.email;
    viaDeveloperLogin = identity.via === "developer-login";
  } catch (error) {
    if (error instanceof AuthError) {
      // Developer username/password login; the owner email account
      // also works from there (recovery).
      redirect("/admin/login");
    }
    throw error;
  }
  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-40 border-b bg-background/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-3 sm:px-4">
          <Link
            href="/admin"
            className="flex min-w-0 items-center gap-2.5 rounded-md"
          >
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-b from-brand-600 to-brand-950 text-white shadow-sm ring-1 ring-inset ring-white/20">
              <ShieldCheck className="size-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold leading-tight">
                Developer Panel
              </p>
              <p className="truncate text-xs leading-tight text-muted-foreground">
                Flexpharma · Platform administration
              </p>
            </div>
          </Link>
          {email || viaDeveloperLogin ? (
            <div className="flex shrink-0 items-center gap-2">
              <span className="hidden max-w-48 truncate rounded-full border bg-card px-2.5 py-1 text-xs font-medium text-muted-foreground md:inline">
                {email}
              </span>
              {/* No profile/settings hrefs: a platform admin has no
                  pharmacy profile, so the menu is Sign out only —
                  it replaces the separate logout button that used
                  to sit here. */}
              {viaDeveloperLogin && !email ? (
                <form action={developerLogoutAction}>
                  <Button type="submit" variant="outline" size="sm">
                    <LogOut className="size-4" aria-hidden="true" />
                    Log out
                  </Button>
                </form>
              ) : (
                <AccountMenu />
              )}
            </div>
          ) : null}
        </div>
        {/* Badge streams in: the shell + page never wait on the
            pending-payment count (owner 2026-12-19, panel speed).
            On Subscriptions the page shares this cached fetch. */}
        <Suspense fallback={<AdminNav pendingPayments={0} />}>
          <AdminNavWithBadge />
        </Suspense>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
    </div>
  );
}

/** Pending-payment badge on the Subscriptions tab. Best-effort: a
 * failed count drops the badge, never the panel. */
async function AdminNavWithBadge() {
  let pendingPayments = 0;
  try {
    pendingPayments = (await listSubscriptionPayments("pending")).length;
  } catch {
    pendingPayments = 0;
  }
  return <AdminNav pendingPayments={pendingPayments} />;
}
