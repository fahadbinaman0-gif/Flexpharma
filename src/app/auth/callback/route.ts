import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";

/**
 * Auth callback: turns a Supabase email link into a session, then
 * redirects to the `next` destination. `next` must be a same-site
 * path — an absolute URL supplied by the browser is never trusted as a
 * redirect target.
 *
 * Two link shapes are accepted:
 * 1. token_hash — the password-reset email links straight here with
 *    ?token_hash=...&type=recovery (see the Reset Password template
 *    in Supabase). verifyOtp checks the hash directly, so the reset
 *    works no matter which browser or app opens the link.
 * 2. code — the PKCE code from Supabase's /verify redirect, used by
 *    email confirmation. This needs the PKCE verifier cookie from the
 *    browser that requested the email, so it only works when the link
 *    opens in that same browser — Gmail's in-app view or a second
 *    browser breaks it, which is why password reset uses shape 1.
 */
export async function GET(request: NextRequest) {
  const requestUrl = new URL(request.url);
  const rawNext = requestUrl.searchParams.get("next") ?? "/dashboard";
  const next =
    rawNext.startsWith("/") &&
    !rawNext.startsWith("//") &&
    !rawNext.startsWith("/\\")
      ? rawNext
      : "/dashboard";

  if (isSupabaseConfigured()) {
    const supabase = await createClient();
    const tokenHash = requestUrl.searchParams.get("token_hash");
    const type = requestUrl.searchParams.get("type");
    if (tokenHash && type === "recovery") {
      const { error } = await supabase.auth.verifyOtp({
        token_hash: tokenHash,
        type: "recovery",
      });
      if (!error) {
        // An invited staff member accepts the invite through this link:
        // activate their 'invited' membership now, so the dashboard
        // (which requires an active membership) lets them in. Best
        // effort — a failure here just means the login path retries it.
        await supabase.rpc("activate_invited_membership");
        return NextResponse.redirect(new URL(next, request.url));
      }
    } else {
      const code = requestUrl.searchParams.get("code");
      if (code) {
        const { data, error } =
          await supabase.auth.exchangeCodeForSession(code);
        if (!error) {
          // An invited staff member accepts the invite through this link:
          // activate their 'invited' membership now, so the dashboard
          // (which requires an active membership) lets them in. Best
          // effort — a failure here just means the login path retries it.
          await supabase.rpc("activate_invited_membership");
          // Google sign-in (2026-12-16): an existing user goes to the
          // dashboard; a brand-new Google user has no pharmacy yet, so
          // send them to onboarding to create it (same as email
          // registration). Membership is looked up by user id, so an
          // email account linked to the same Google identity lands in
          // its existing pharmacy.
          if (next === "/dashboard" && data.user) {
            const { data: memberships } = await supabase
              .from("memberships")
              .select("id")
              .eq("user_id", data.user.id)
              .eq("status", "active")
              .limit(1);
            if (!memberships || memberships.length === 0) {
              return NextResponse.redirect(
                new URL("/create-pharmacy", request.url),
              );
            }
          }
          return NextResponse.redirect(new URL(next, request.url));
        }
      }
    }
  }

  // No usable token, not configured, or the exchange failed: send the
  // user to login with a safe error flag instead of leaking details.
  const loginUrl = new URL("/login", request.url);
  loginUrl.searchParams.set("error", "auth_callback_failed");
  return NextResponse.redirect(loginUrl);
}
