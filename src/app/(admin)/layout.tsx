import { connection } from "next/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { AdminNav } from "@/components/admin/admin-nav";
import { AccountMenu } from "@/components/layout/account-menu";
import { AuthError } from "@/lib/server/membership";
import { requirePlatformAdmin } from "@/lib/server/platform-admin";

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
  try {
    const user = await requirePlatformAdmin();
    email = user.email;
  } catch (error) {
    if (error instanceof AuthError) {
      if (error.code === "unauthenticated") redirect("/login");
      redirect("/dashboard"); // forbidden: not a platform admin
    }
    throw error;
  }
  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-40 border-b bg-background/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4">
          <Link
            href="/admin"
            className="flex min-w-0 items-center gap-2.5 rounded-md"
          >
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-brand-950 text-white shadow-sm">
              <ShieldCheck className="size-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold leading-tight">
                Flexpharma — Developer Panel
              </p>
              <p className="truncate text-xs leading-tight text-muted-foreground">
                Platform administration
              </p>
            </div>
          </Link>
          {email ? (
            <div className="flex items-center gap-1.5">
              {/* No profile/settings hrefs: a platform admin has no
                  pharmacy profile, so the menu is Sign out only —
                  it replaces the separate logout button that used
                  to sit here. */}
              <AccountMenu />
            </div>
          ) : null}
        </div>
        <AdminNav />
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
    </div>
  );
}
