"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/lib/i18n/language-context";
import { createClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/env";

/**
 * "Continue with Google" (owner request 2026-12-16).
 * Starts Supabase Auth OAuth; Google sends the user back through
 * /auth/callback, which exchanges the code for a session and routes
 * existing users to the dashboard and brand-new users (no pharmacy
 * yet) to onboarding. The Google provider itself is enabled in the
 * Supabase dashboard — until then this button surfaces a friendly
 * error instead of breaking the page.
 */
export function GoogleAuthButton({
  onError,
}: {
  onError: (message: string) => void;
}) {
  const { t } = useLanguage();
  const [isPending, setIsPending] = useState(false);

  const onClick = async () => {
    if (!isSupabaseConfigured()) {
      onError(t.auth.googleFailed);
      return;
    }
    setIsPending(true);
    const supabase = createClient();
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}/auth/callback`,
      },
    });
    // On success the browser leaves for Google, so only an error
    // (e.g. provider not enabled yet) lands back here.
    if (error) {
      setIsPending(false);
      onError(t.auth.googleFailed);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <Button
        type="button"
        variant="outline"
        className="h-11 w-full gap-2.5 rounded-full border-brand-100 bg-white font-semibold shadow-sm hover:bg-brand-50 dark:bg-white/5"
        disabled={isPending}
        onClick={onClick}
      >
        <GoogleMark />
        {isPending ? "…" : t.auth.continueWithGoogle}
      </Button>
      <div className="flex items-center gap-3" aria-hidden="true">
        <span className="h-px flex-1 bg-border" />
        <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          {t.auth.orDivider}
        </span>
        <span className="h-px flex-1 bg-border" />
      </div>
    </div>
  );
}

/** Google "G" mark in the official four colours. */
function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" className="size-4.5 shrink-0" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.5 12.3c0-.9-.1-1.5-.3-2.2H12v4.3h6.5c-.1 1.1-.8 2.7-2.4 3.8l3.7 2.9c2.3-2.1 3.7-5.2 3.7-8.8z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.2 0 5.9-1.1 7.9-2.9l-3.7-2.9c-1 .7-2.4 1.2-4.2 1.2-3.2 0-5.9-2.1-6.8-5L1.3 17.3C3.3 21.3 7.3 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.2 14.4c-.2-.7-.4-1.5-.4-2.4s.1-1.7.4-2.4L1.3 6.7C.5 8.3 0 10.1 0 12s.5 3.7 1.3 5.3l3.9-2.9z"
      />
      <path
        fill="#EA4335"
        d="M12 4.7c1.8 0 3 .8 3.7 1.4l3.3-3.2C17.9 1.1 15.2 0 12 0 7.3 0 3.3 2.7 1.3 6.7l3.9 2.9c.9-2.8 3.6-4.9 6.8-4.9z"
      />
    </svg>
  );
}
