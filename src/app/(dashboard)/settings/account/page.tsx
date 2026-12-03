import { redirect } from "next/navigation";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { AccountForm } from "@/components/settings/account-form";
import { BackToSettingsLink } from "@/components/settings/back-to-settings-link";
import { getCurrentRole, getCurrentUser } from "@/lib/server/membership";
import { getMyProfile } from "@/lib/server/settings";
import { getServerDictionary } from "@/lib/i18n/server";

/**
 * Settings sub-page — my account (personal details). Owner only; the
 * settings layout enforces settings.manage before this renders. The
 * values come from the profiles row (the stored source of truth);
 * when the row is somehow missing, the auth display name is the
 * fallback for the name and the optional fields start blank.
 */
export default async function SettingsAccountPage() {
  const t = await getServerDictionary();
  const [user, role, profile] = await Promise.all([
    getCurrentUser(),
    getCurrentRole(),
    getMyProfile(),
  ]);
  if (!user) redirect("/dashboard");

  return (
    <div>
      <BackToSettingsLink />
      <PageHeader
        title={t.pages.settings.accountTitle}
        description={t.pages.settings.accountDescription}
      />
      <Card>
        <CardContent className="pt-6">
          <AccountForm
            defaultValues={{
              fullName: profile?.full_name ?? user.fullName ?? "",
              phone: profile?.phone ?? "",
              dateOfBirth: profile?.date_of_birth ?? "",
              gender:
                profile?.gender === "male" || profile?.gender === "female"
                  ? profile.gender
                  : "",
              address: profile?.address ?? "",
            }}
            email={user.email ?? "—"}
            role={role ?? "—"}
            avatarUrl={profile?.avatar_url ?? null}
          />
        </CardContent>
      </Card>
    </div>
  );
}
