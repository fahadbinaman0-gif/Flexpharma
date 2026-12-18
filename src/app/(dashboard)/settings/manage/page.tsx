import { Database, GitBranch, Users } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { HubLinkCard } from "@/components/layout/hub-link-card";
import { BackToSettingsLink } from "@/components/settings/back-to-settings-link";
import { getServerDictionary } from "@/lib/i18n/server";

/**
 * Settings sub-page — Manage (Branches, Staff, Demo data).
 * Compact professional rows like the Settings hub (owner,
 * 2026-12-17: no description paragraphs). Owner only; the
 * settings layout enforces settings.manage.
 */
export default async function SettingsManagePage() {
  const t = await getServerDictionary();

  const links = [
    {
      href: "/branches",
      icon: GitBranch,
      title: t.pages.settings.branches,
    },
    {
      href: "/staff",
      icon: Users,
      title: t.pages.settings.staff,
    },
    {
      href: "/medicines",
      icon: Database,
      title: t.pages.settings.demoData,
    },
  ];

  return (
    <div>
      <BackToSettingsLink />
      <PageHeader title={t.pages.settings.manageTitle} />
      <div className="grid gap-3 sm:grid-cols-2">
        {links.map((link) => (
          <HubLinkCard
            key={link.href}
            href={link.href}
            icon={link.icon}
            title={link.title}
          />
        ))}
      </div>
    </div>
  );
}
