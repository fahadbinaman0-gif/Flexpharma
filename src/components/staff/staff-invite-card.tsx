"use client";

import { useState, useTransition } from "react";
import { Check, CircleAlert, Copy, Mail, RotateCcw, ShieldCheck, UserRound, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useLanguage } from "@/lib/i18n/language-context";
import {
  inviteStaffAction,
  resendInviteAction,
  revokeInviteAction,
} from "@/lib/server/staff-invite-actions";
import type { StaffInvite } from "@/lib/server/staff-invites";

/**
 * Invite by email (owner 2026-12-20): owner sends, staff sets own
 * password from the join link. Pending list with resend/cancel.
 * If the email could not be sent, the join link is shown to copy.
 */
export function StaffInviteCard({ invites }: { invites: StaffInvite[] }) {
  const { t, locale } = useLanguage();
  const p = t.staff;
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"staff" | "manager">("staff");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [link, setLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [isPending, startTransition] = useTransition();

  const show = (r: { ok: boolean; message?: string; joinLink?: string; emailSent?: boolean; error?: string }) => {
    if (!r.ok) { setError(r.error ?? "Could not send invite."); return; }
    setNotice(r.message ?? null);
    setLink(r.emailSent ? null : (r.joinLink ?? null));
    setCopied(false);
  };

  const submit = () => {
    setError(null); setNotice(null); setLink(null);
    startTransition(async () => {
      const fd = new FormData();
      fd.set("email", email); fd.set("role", role);
      const r = await inviteStaffAction(fd);
      show(r);
      if (r.ok) setEmail("");
    });
  };

  const fmtDate = (iso: string) =>
    new Intl.DateTimeFormat(locale === "bn" ? "bn-BD" : "en-GB", {
      day: "numeric", month: "short",
    }).format(new Date(iso));

  return (
    <div className="flex flex-col gap-3">
      {error ? (
        <div role="alert" className="flex gap-2.5 rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" /><p>{error}</p>
        </div>
      ) : null}
      {notice ? (
        <div className="rounded-xl bg-brand-50 p-3 text-sm text-brand-900 dark:bg-brand-950 dark:text-brand-100">
          <p>{notice}</p>
          {link ? (
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <span className="min-w-0 flex-1 basis-40 truncate text-xs">{link}</span>
              <Button type="button" size="sm" variant="outline" className="shrink-0"
                onClick={() => { navigator.clipboard?.writeText(link); setCopied(true); }}>
                {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                {copied ? p.inviteCopied : p.inviteCopyLink}
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Label htmlFor="invite-email">{p.email}</Label>
          <Input id="invite-email" type="email" placeholder={p.emailPlaceholder}
            value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div className="flex flex-col gap-2">
          <Label>{p.role}</Label>
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1" role="group" aria-label={p.role}>
            {([["staff", p.roles.staff, UserRound], ["manager", p.roles.manager, ShieldCheck]] as const).map(
              ([value, label, Icon]) => (
                <button key={value} type="button" aria-pressed={role === value}
                  onClick={() => setRole(value)}
                  className={role === value
                    ? "flex h-9 items-center justify-center gap-1.5 rounded-lg bg-background text-sm font-semibold shadow-sm"
                    : "flex h-9 items-center justify-center gap-1.5 rounded-lg text-sm text-muted-foreground"}>
                  <Icon className="size-4" aria-hidden="true" />{label}
                </button>
              ),
            )}
          </div>
        </div>
      </div>
      <p className="text-xs text-muted-foreground">{p.inviteHint}</p>
      <Button type="button" className="h-11 w-full sm:w-auto" disabled={isPending || !email} onClick={submit}>
        <Mail className="size-4" aria-hidden="true" />
        {isPending ? p.inviteSending : p.inviteSend}
      </Button>

      {invites.length > 0 ? (
        <div className="flex flex-col gap-2">
          <p className="text-sm font-semibold">{p.invitePending}</p>
          {invites.map((invite) => (
            <div key={invite.id} className="flex flex-wrap items-center gap-2 rounded-xl border p-3">
              <div className="min-w-0 flex-1 basis-40">
                <p className="truncate text-sm font-medium">{invite.email}</p>
                <p className="text-xs text-muted-foreground">
                  {invite.role === "manager" ? p.roles.manager : p.roles.staff}
                  {" · "}
                  {invite.status === "expired"
                    ? p.inviteExpired
                    : p.inviteExpires.replace("{date}", fmtDate(invite.expiresAt))}
                </p>
              </div>
              <Button type="button" size="sm" variant="outline" disabled={isPending}
                onClick={() => startTransition(async () => { setError(null); show(await resendInviteAction(invite.id)); })}>
                <RotateCcw className="size-3.5" aria-hidden="true" />{p.inviteResend}
              </Button>
              <Button type="button" size="sm" variant="ghost" disabled={isPending} aria-label={p.inviteRevoke}
                onClick={() => startTransition(async () => { await revokeInviteAction(invite.id); })}>
                <X className="size-4" aria-hidden="true" />
              </Button>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
