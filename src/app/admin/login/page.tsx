import Link from "next/link";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { DeveloperLoginForm } from "@/components/admin/developer-login-forms";
import { hasDeveloperSession } from "@/lib/server/developer-session";
import { isPlatformAdmin } from "@/lib/server/platform-admin";

/**
 * Developer Panel login (owner, 2026-12-19) — cPanel-style username
 * + password. The owner Google/email account also opens the panel
 * (recovery), linked below.
 */
export const instant = false;

export default async function AdminLoginPage() {
  await connection();
  const [developerSession, platformAdmin] = await Promise.all([
    hasDeveloperSession(),
    isPlatformAdmin(),
  ]);
  if (developerSession || platformAdmin) {
    redirect("/admin");
  }
  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4 py-10">
      <Card className="w-full max-w-sm shadow-lg">
        <CardContent className="space-y-5 p-6">
          <div className="space-y-2 text-center">
            <span className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-gradient-to-b from-brand-600 to-brand-950 text-white shadow-sm ring-1 ring-inset ring-white/20">
              <ShieldCheck className="size-6" aria-hidden="true" />
            </span>
            <h1 className="text-xl font-bold">Developer Panel</h1>
            <p className="text-sm text-muted-foreground">
              Flexpharma · Platform administration
            </p>
          </div>
          <DeveloperLoginForm />
          <p className="text-center text-sm text-muted-foreground">
            Owner account?{" "}
            <Link
              href="/login"
              className="font-medium text-brand-700 underline-offset-4 hover:underline dark:text-brand-300"
            >
              Sign in with email
            </Link>
          </p>
        </CardContent>
      </Card>
    </main>
  );
}
