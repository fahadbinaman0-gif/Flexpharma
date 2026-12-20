import Link from "next/link";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { JoinForm } from "@/components/auth/join-form";
import { findInviteByToken } from "@/lib/server/staff-invites";
import { getCurrentUser } from "@/lib/server/membership";
import { getServerDictionary } from "@/lib/i18n/server";
import { inviteStatus } from "@/lib/staff-invites";

/**
 * Staff join page (owner 2026-12-20): opened from the invite email
 * link. Token checked server-side (hashed lookup); invalid/expired
 * shows a friendly message, never invite details.
 */
export default async function JoinPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const t = await getServerDictionary();
  const invite = await findInviteByToken(token);
  const valid = invite !== null && inviteStatus(invite) === "pending";
  const user = valid ? await getCurrentUser() : null;

  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <CardTitle>
          {valid
            ? t.auth.joinTitle.replace("{pharmacy}", invite.pharmacyName)
            : t.auth.loginAsStaff}
        </CardTitle>
        <CardDescription>
          {valid
            ? t.auth.joinSubtitle
                .replace("{role}", invite.role === "manager" ? t.staff.roles.manager : t.staff.roles.staff)
                .replace("{email}", invite.email)
            : t.auth.joinInvalid}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {valid ? (
          <JoinForm token={token} email={invite.email} signedInEmail={user?.email ?? null} />
        ) : (
          <Link href="/login?role=staff" className="text-sm font-medium text-brand-700 hover:underline">
            {t.auth.backToLogin}
          </Link>
        )}
      </CardContent>
    </Card>
  );
}
