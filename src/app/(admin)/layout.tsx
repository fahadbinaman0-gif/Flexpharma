import { connection } from "next/server";
import { redirect } from "next/navigation";
import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { LogoutButton } from "@/components/layout/logout-button";
import { AuthError } from "@/lib/server/membership";
import { requirePlatformAdmin } from "@/lib/server/platform-admin";

/** Developer Panel navigation (grows with each step). */
const ADMIN_NAV = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/pharmacies", label: "Pharmacies" },
  { href: "/admin/subscriptions", label: "Subscriptions" },
  { href: "/admin/audit", label: "Audit log" },
  { href: "/admin/settings", label: "Settings" },
];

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
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-brand-700 text-white">
              <ShieldCheck className="size-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold leading-tight">
                PharmacyOS BD — Developer Panel
              </p>
              <p className="truncate text-xs leading-tight text-muted-foreground">
                Platform administration
              </p>
            </div>
          </div>
          {email ? <LogoutButton email={email} /> : null}
        </div>
        <nav
          aria-label="Developer Panel"
          className="mx-auto flex max-w-6xl gap-1 px-4 pb-2"
        >
          {ADMIN_NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="rounded-md px-3 py-1.5 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
    </div>
  );
}
