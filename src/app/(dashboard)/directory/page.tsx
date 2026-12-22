import {
  Building2,
  FlaskConical,
  Layers,
  Pill,
} from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { HubLinkCard } from "@/components/layout/hub-link-card";
import { DirectorySearch } from "@/components/directory/directory-search";
import { getDirectoryCounts } from "@/lib/server/directory";
import { getServerDictionary } from "@/lib/i18n/server";

/**
 * Medicine Directory landing (MedEx-style, in-app): a big live
 * search box with dosage-form suggestions, four browse cards — Brands, Generics, Companies, Dosage forms —
 * each with its live count. Everything here reads the global DGDA
 * catalog; nothing here edits it.
 */
export default async function DirectoryPage() {
  const counts = await getDirectoryCounts();
  const t = await getServerDictionary();

  const stats = [
    {
      label: t.directory.brands,
      count: counts.brands,
      href: "/directory/brands",
      icon: Pill,
    },
    {
      label: t.directory.generics,
      count: counts.generics,
      href: "/directory/generics",
      icon: FlaskConical,
    },
    {
      label: t.directory.companies,
      count: counts.manufacturers,
      href: "/directory/companies",
      icon: Building2,
    },
    {
      label: t.directory.forms,
      count: counts.forms,
      href: "/directory/forms",
      icon: Layers,
    },
  ];

  return (
    <div>
      <PageHeader title={t.directory.title} />

      <div className="mb-6">
        <DirectorySearch />
        <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
          {t.directory.searchHint}
        </p>
      </div>

      <h2 className="mb-3 text-sm font-medium text-muted-foreground">
        {t.directory.browseBy}
      </h2>
      <div className="grid gap-3 sm:grid-cols-2">
        {stats.map((stat) => (
          <HubLinkCard
            key={stat.label}
            href={stat.href}
            icon={stat.icon}
            title={stat.label}
            value={
              stat.count > 0 ? stat.count.toLocaleString("en-US") : "—"
            }
          />
        ))}
      </div>

      <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
        {t.catalog.attribution}
      </p>
    </div>
  );
}
