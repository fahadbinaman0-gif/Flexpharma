import Link from "next/link";
import {
  Building2,
  FlaskConical,
  Layers,
  Pill,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { DirectorySearch } from "@/components/directory/directory-search";
import { getDirectoryCounts } from "@/lib/server/directory";
import { getServerDictionary } from "@/lib/i18n/server";

/**
 * Medicine Directory landing (MedEx-style, in-app): a big live
 * search box with dosage-form suggestions, four stat cards, and
 * four browse cards — Brands, Generics, Companies, Dosage forms —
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
      <PageHeader
        title={t.directory.title}
        description={t.directory.description}
      />

      <div className="mb-6">
        <DirectorySearch />
        <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
          {t.directory.searchHint}
        </p>
      </div>

      <div className="mb-6 grid gap-4 grid-cols-2 lg:grid-cols-4">
        {stats.map((stat) => (
          <Card key={stat.label}>
            <CardContent className="pt-6">
              <p className="text-xs text-muted-foreground">{stat.label}</p>
              <p className="mt-1 text-2xl font-bold">
                {stat.count > 0 ? stat.count.toLocaleString("en-US") : "—"}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>

      <h2 className="mb-3 text-sm font-medium text-muted-foreground">
        {t.directory.browseBy}
      </h2>
      <div className="grid gap-4 sm:grid-cols-2">
        {stats.map((stat) => {
          const Icon = stat.icon;
          return (
            <Link key={stat.label} href={stat.href}>
              <Card className="transition-all hover:-translate-y-0.5 hover:border-brand-700 hover:shadow-lg">
                <CardContent className="flex items-center gap-3 pt-6">
                  <Icon
                    className="size-8 shrink-0 text-brand-700"
                    aria-hidden="true"
                  />
                  <span>
                    <span className="block font-medium">{stat.label}</span>
                    <span className="block text-sm text-muted-foreground">
                      {stat.count > 0
                        ? stat.count.toLocaleString("en-US")
                        : "—"}
                    </span>
                  </span>
                </CardContent>
              </Card>
            </Link>
          );
        })}
      </div>

      <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
        {t.catalog.attribution}
      </p>
    </div>
  );
}
