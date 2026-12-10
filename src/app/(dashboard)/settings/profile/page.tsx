import { redirect } from "next/navigation";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { PharmacyProfileForm } from "@/components/settings/pharmacy-profile-form";
import { BackToSettingsLink } from "@/components/settings/back-to-settings-link";
import { getMyProfile, getPharmacyProfile } from "@/lib/server/settings";
import { getServerDictionary } from "@/lib/i18n/server";

/**
 * Settings sub-page — pharmacy profile. Owner only; the settings
 * layout enforces settings.manage before this renders.
 */
export default async function SettingsProfilePage() {
  const t = await getServerDictionary();
  const [profile, myProfile] = await Promise.all([
    getPharmacyProfile(),
    getMyProfile(),
  ]);
  if (!profile) redirect("/dashboard");

  return (
    <div>
      <BackToSettingsLink />
      <PageHeader
        title={t.pages.settings.profileTitle}
        description={t.pages.settings.profileDescription}
      />
      <Card>
        <CardContent className="pt-6">
          <PharmacyProfileForm
            avatarUrl={myProfile?.avatar_url ?? null}
            defaultValues={{
              pharmacyName: profile.name,
              phone: profile.phone,
              address: profile.address,
              drugLicense: profile.drug_license_no ?? "",
              proprietor: profile.proprietor_name ?? "",
              email: profile.email ?? "",
              openingHours: profile.opening_hours ?? "",
            }}
          />
        </CardContent>
      </Card>
    </div>
  );
}
