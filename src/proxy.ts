import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import {
  SUPABASE_PLACEHOLDER_ANON_KEY,
  SUPABASE_PLACEHOLDER_URL,
  getSupabaseAnonKey,
  getSupabaseUrl,
  isSupabaseConfigured,
} from "@/lib/supabase/env";

/**
 * Proxy (Next 16) — session-presence check + route protection.
 * (Token refresh happens in the dashboard layout / server actions,
 * where getUser() runs; the proxy itself makes no network call.)
 *
 * This is an OPTIMISTIC check only: it redirects based on whether a
 * session exists. Real authorization always happens again on the server
 * (dashboard layout + requireMembership / requirePermission), so a
 * request that slips past the proxy still cannot read another
 * pharmacy's data — RLS is the final safety net.
 *
 * When Supabase is not configured yet there can be no session, so
 * protected paths go to /login, where a clear "not configured" notice
 * is shown instead of a crash.
 *
 * Fail-closed allowlist: ONLY the auth pages and the public marketing
 * pages are public. Every other path (including "/create-pharmacy" —
 * the onboarding page lives at the top level, not under "/onboarding")
 * requires a session. A denylist would silently miss any new route
 * added later. "/" is the public landing page for visitors; signed-in
 * users are sent on to the app (see below).
 */
const PUBLIC_PATHS = [
  "/",
  "/pricing",
  "/contact",
  "/faq",
  // Buying guide (owner, 2026-12-22): public SEO page.
  "/guide",
  // Generic-search SEO page (owner, 2026-12-26): public.
  "/pharmacy-software-bangladesh",
  "/privacy",
  "/terms",
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
  "/auth/callback",
  // Developer Panel username/password login (owner, 2026-12-19).
  "/admin/login",
  // Staff invite join link (owner 2026-12-20): token checked server-side.
  "/join",
  // PWA (offline Phase 1): the service worker, the manifest and the
  // offline fallback page must load with NO session — the browser
  // fetches them for logged-out visitors too, and the offline page
  // is exactly what an offline user sees. They carry no data.
  "/serwist",
  "/manifest.webmanifest",
  "/offline",
  // SEO (user, 2026-12-10): robots.txt and sitemap.xml must load
  // with NO session — search engines fetch them without logging in.
  "/robots.txt",
  "/sitemap.xml",
  // Public invoice PDF: a scanned QR opens the receipt's PDF with no
  // login. The sale's random UUID in the URL is the only key; the
  // route itself returns one sale only, never a list.
  "/i",
];

function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`),
  );
}

export default async function proxy(request: NextRequest) {
  // The dashboard layout reads this header to know which module the
  // request targets, so the Owner's module switches can refuse a
  // direct visit to a switched-off page. It carries only the path.
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-pathname", request.nextUrl.pathname);
  const response = NextResponse.next({
    request: { headers: requestHeaders },
  });
  const { pathname } = request.nextUrl;

  if (!isSupabaseConfigured()) {
    if (!isPublicPath(pathname)) {
      return NextResponse.redirect(new URL("/login", request.url));
    }
    return response;
  }

  const supabase = createServerClient(
    getSupabaseUrl() || SUPABASE_PLACEHOLDER_URL,
    getSupabaseAnonKey() || SUPABASE_PLACEHOLDER_ANON_KEY,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value, options }) => {
            request.cookies.set(name, value);
            response.cookies.set(name, value, options);
          });
        },
      },
    },
  );

  // Session-presence check only (no network): getSession() reads the
  // session from the cookies, while getUser() validates the token with
  // Supabase Auth on every request — that extra round trip ran on
  // EVERY navigation and was a visible part of why pages felt slow
  // on mobile. The token is still validated, just one step later: the
  // dashboard layout and every server action call getUser(), so an
  // expired or forged cookie still ends at /login and can never read
  // another pharmacy's data (RLS is the final safety net).
  const {
    data: { session },
  } = await supabase.auth.getSession();
  const user = session?.user ?? null;

  if (!user && !isPublicPath(pathname)) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  if (user && (pathname === "/login" || pathname === "/register" || pathname === "/")) {
    // Signed-in users go to the app; the dashboard layout sends users
    // without a pharmacy on to onboarding.
    return NextResponse.redirect(new URL("/dashboard", request.url));
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
