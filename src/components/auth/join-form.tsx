"use client";

import { useState, useTransition } from "react";
import { CircleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/ui/password-input";
import { useLanguage } from "@/lib/i18n/language-context";
import { createClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import {
  joinSignedInAction,
  joinWithPasswordAction,
} from "@/lib/server/staff-invite-actions";

/** Join form: name + own password, or Google (returns to this link). */
export function JoinForm({
  token,
  email,
  signedInEmail,
}: {
  token: string;
  email: string;
  signedInEmail: string | null;
}) {
  const { t } = useLanguage();
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const match =
    signedInEmail !== null &&
    signedInEmail.toLowerCase() === email.toLowerCase();

  const google = async () => {
    if (!isSupabaseConfigured()) { setError(t.auth.googleFailed); return; }
    const supabase = createClient();
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}/auth/callback?next=/join/${token}`,
        queryParams: { login_hint: email },
      },
    });
    if (error) setError(t.auth.googleFailed);
  };

  return (
    <div className="flex flex-col gap-4">
      {error ? (
        <div role="alert" className="flex gap-2.5 rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" /><p>{error}</p>
        </div>
      ) : null}

      {match ? (
        <>
          <p className="text-sm text-muted-foreground">
            {t.auth.joinSignedIn.replace("{email}", signedInEmail)}
          </p>
          <Button type="button" className="w-full" disabled={isPending}
            onClick={() => startTransition(async () => {
              const r = await joinSignedInAction(token);
              if (!r.ok) setError(r.error);
            })}>
            {isPending ? "…" : t.auth.joinAccept}
          </Button>
        </>
      ) : (
        <form className="flex flex-col gap-4" noValidate
          onSubmit={(e) => {
            e.preventDefault();
            setError(null);
            const fd = new FormData(e.currentTarget);
            startTransition(async () => {
              const r = await joinWithPasswordAction(token, fd);
              if (!r.ok) setError(r.error);
            });
          }}>
          <div className="flex flex-col gap-2">
            <Label htmlFor="join-name">{t.auth.joinName}</Label>
            <Input id="join-name" name="name" autoComplete="name" placeholder={t.staff.namePlaceholder} />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="join-email">{t.auth.email}</Label>
            <Input id="join-email" type="email" value={email} readOnly />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="join-password">{t.auth.password}</Label>
            <PasswordInput id="join-password" name="password" autoComplete="new-password" />
            <p className="text-xs text-muted-foreground">{t.staff.passwordHint}</p>
          </div>
          <Button type="submit" className="w-full" disabled={isPending}>
            {isPending ? "…" : t.auth.joinButton}
          </Button>
        </form>
      )}

      {!match ? (
        <Button type="button" variant="outline" className="w-full" onClick={google}>
          {t.auth.continueWithGoogle}
        </Button>
      ) : null}
    </div>
  );
}
