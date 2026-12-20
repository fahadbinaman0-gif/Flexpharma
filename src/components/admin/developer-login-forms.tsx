"use client";

import { useState, useTransition } from "react";
import { KeyRound, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  developerLoginAction,
  setDeveloperLoginAction,
} from "@/lib/server/developer-login";

/** cPanel-style Developer Panel login card (username + password). */
export function DeveloperLoginForm() {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(formData: FormData) {
    setError(null);
    startTransition(async () => {
      const result = await developerLoginAction(formData);
      if (result && !result.ok) {
        setError(result.error ?? "Wrong username or password.");
      }
    });
  }

  return (
    <form action={submit} className="space-y-3">
      <div className="space-y-1.5">
        <label htmlFor="dev-username" className="text-sm font-medium">
          Username
        </label>
        <Input
          id="dev-username"
          name="username"
          autoComplete="username"
          required
          className="min-w-0"
        />
      </div>
      <div className="space-y-1.5">
        <label htmlFor="dev-password" className="text-sm font-medium">
          Password
        </label>
        <Input
          id="dev-password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          className="min-w-0"
        />
      </div>
      {error ? (
        <p role="alert" className="text-sm font-medium text-destructive">
          {error}
        </p>
      ) : null}
      <Button type="submit" className="w-full" disabled={pending}>
        <ShieldCheck className="size-4" aria-hidden="true" />
        {pending ? "Checking…" : "Log in"}
      </Button>
    </form>
  );
}

/** Set/change developer login (Admin Settings, platform admin only). */
export function SetDeveloperLoginForm({
  currentUsername,
}: {
  currentUsername: string | null;
}) {
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(formData: FormData) {
    setError(null);
    setMessage(null);
    startTransition(async () => {
      const result = await setDeveloperLoginAction(formData);
      if (!result.ok) {
        setError(result.error ?? "Could not save.");
      } else {
        setMessage(result.message ?? "Saved.");
      }
    });
  }

  return (
    <form action={submit} className="space-y-3">
      <p className="text-sm text-muted-foreground">
        {currentUsername
          ? `Current username: ${currentUsername}. Set a new password below.`
          : "Not set yet. Create a username and password for /admin/login."}
      </p>
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="space-y-1.5">
          <label htmlFor="set-dev-username" className="text-sm font-medium">
            Username
          </label>
          <Input
            id="set-dev-username"
            name="username"
            defaultValue={currentUsername ?? ""}
            autoComplete="off"
            required
            className="min-w-0"
          />
        </div>
        <div className="space-y-1.5">
          <label htmlFor="set-dev-password" className="text-sm font-medium">
            New password
          </label>
          <Input
            id="set-dev-password"
            name="password"
            type="password"
            autoComplete="new-password"
            required
            minLength={8}
            className="min-w-0"
          />
        </div>
        <div className="space-y-1.5">
          <label htmlFor="set-dev-confirm" className="text-sm font-medium">
            Confirm password
          </label>
          <Input
            id="set-dev-confirm"
            name="confirm"
            type="password"
            autoComplete="new-password"
            required
            minLength={8}
            className="min-w-0"
          />
        </div>
      </div>
      {error ? (
        <p role="alert" className="text-sm font-medium text-destructive">
          {error}
        </p>
      ) : null}
      {message ? (
        <p className="text-sm font-medium text-emerald-600">{message}</p>
      ) : null}
      <Button type="submit" disabled={pending}>
        <KeyRound className="size-4" aria-hidden="true" />
        {pending ? "Saving…" : "Save developer login"}
      </Button>
    </form>
  );
}
