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
 * Proxy (Next 16) — session refresh + route protection.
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
  "/privacy",
  "/terms",
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
  "/auth/callback",
];

function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`),
  );
}

export default async function proxy(request: NextRequest) {
  const response = NextResponse.next({ request });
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

  // getUser() validates the token with Supabase — never getSession() here.
  const {
    data: { user },
  } = await supabase.auth.getUser();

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
