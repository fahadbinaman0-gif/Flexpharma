import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { BackToSettingsLink } from "@/components/settings/back-to-settings-link";
import { getServerDictionary } from "@/lib/i18n/server";

/**
 * Settings sub-page — Manage (Branches, Staff, Demo data). This is
 * the Manage section the old Settings page had, now on its own page.
 * Owner only; the settings layout enforces settings.manage.
 */
export default async function SettingsManagePage() {
  const t = await getServerDictionary();

  const links = [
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
      <BackToSettingsLink />
      <PageHeader
        title={t.pages.settings.manageTitle}
        description={t.pages.settings.manageDescription}
      />
      <div className="grid gap-4 sm:grid-cols-3">
        {links.map((link) => (
          <Link key={link.href} href={link.href}>
            <Card className="h-full transition-all hover:-translate-y-0.5 hover:border-brand-600 hover:shadow-lg">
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
