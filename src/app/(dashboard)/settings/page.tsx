import Link from "next/link";
import { redirect } from "next/navigation";
import { Card, CardContent } from "@/components/ui/card";
import {
  AuthError,
  getCurrentRole,
  getCurrentUser,
  requirePermission,
} from "@/lib/server/membership";
import { getPharmacyProfile } from "@/lib/server/settings";
import { AccountForm } from "@/components/settings/account-form";
import { ChangePasswordForm } from "@/components/settings/change-password-form";
import { PharmacyProfileForm } from "@/components/settings/pharmacy-profile-form";
import { LanguageToggle } from "@/components/layout/language-toggle";
import { SubscriptionSection } from "@/components/subscriptions/subscription-section";
import { PageHeader } from "@/components/layout/page-header";
import { getServerDictionary } from "@/lib/i18n/server";

/**
 * Settings — Owner only (Phase 0 permission matrix).
 * The role is checked on the SERVER from the user's membership before
 * anything renders. Staff and Managers are sent back to the dashboard;
 * hiding the sidebar link alone would never be enough.
 *
 * Sections: pharmacy profile (editable), my account (display name),
 * preferences (language), subscription, and links to the pages that
 * manage branches, staff and demo data. There is no delete-pharmacy
 * control: an organization is closed (status), never deleted.
 */
export default async function SettingsPage() {
  try {
    await requirePermission("settings.manage");
  } catch (error) {
    if (error instanceof AuthError) {
      if (error.code === "unauthenticated") redirect("/login");
      if (error.code === "no-membership") redirect("/create-pharmacy");
      redirect("/dashboard"); // forbidden
    }
    throw error;
  }
  const t = await getServerDictionary();
  const [profile, user, role] = await Promise.all([
    getPharmacyProfile(),
    getCurrentUser(),
    getCurrentRole(),
  ]);
  if (!profile || !user) redirect("/dashboard");

  const manageLinks = [
    {
      href: "/branches",
      title: t.pages.settings.branches,
      description: t.branches.description,
    },
    {
      href: "/staff",
      title: t.pages.settings.staff,
      description: t.staff.description,
    },
    {
      href: "/medicines",
      title: t.pages.settings.demoData,
      description: t.pages.settings.demoDataDescription,
    },
  ];

  return (
    <div>
      <PageHeader
        title={t.pages.settings.title}
        description={t.pages.settings.description}
      />

      <h2 className="mb-3 text-base font-semibold">
        {t.pages.settings.profileTitle}
      </h2>
      <Card className="mb-6">
        <CardContent className="pt-6">
          <p className="mb-4 text-sm text-muted-foreground">
            {t.pages.settings.profileDescription}
          </p>
          <PharmacyProfileForm
            defaultValues={{
              pharmacyName: profile.name,
              phone: profile.phone,
              address: profile.address,
            }}
          />
        </CardContent>
      </Card>

      <h2 className="mb-3 text-base font-semibold">
        {t.pages.settings.accountTitle}
      </h2>
      <Card className="mb-6">
        <CardContent className="pt-6">
          <p className="mb-4 text-sm text-muted-foreground">
            {t.pages.settings.accountDescription}
          </p>
          <AccountForm
            defaultValues={{ fullName: user.fullName ?? "" }}
            email={user.email ?? "—"}
            role={role ?? "—"}
          />
        </CardContent>
      </Card>

      <h2 className="mb-3 text-base font-semibold">
        {t.pages.settings.changePasswordTitle}
      </h2>
      <Card className="mb-6">
        <CardContent className="pt-6">
          <p className="mb-4 text-sm text-muted-foreground">
            {t.pages.settings.changePasswordDescription}
          </p>
          <ChangePasswordForm />
        </CardContent>
      </Card>

      <h2 className="mb-3 text-base font-semibold">
        {t.pages.settings.preferencesTitle}
      </h2>
      <Card className="mb-6">
        <CardContent className="pt-6">
          <p className="mb-4 text-sm text-muted-foreground">
            {t.pages.settings.preferencesDescription}
          </p>
          <LanguageToggle />
        </CardContent>
      </Card>

      <SubscriptionSection />

      <h2 className="mb-3 text-base font-semibold">
        {t.pages.settings.manageTitle}
      </h2>
      <p className="mb-4 text-sm text-muted-foreground">
        {t.pages.settings.manageDescription}
      </p>
      <div className="grid gap-4 sm:grid-cols-3">
        {manageLinks.map((link) => (
          <Link key={link.href} href={link.href}>
            <Card className="h-full transition-colors hover:border-brand-600">
              <CardContent className="pt-6">
                <p className="font-medium">{link.title}</p>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                  {link.description}
                </p>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
