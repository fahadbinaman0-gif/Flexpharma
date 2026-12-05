import Link from "next/link";
import {
  Building2,
  ChevronRight,
  CreditCard,
  FolderCog,
  KeyRound,
  Languages,
  Receipt,
  User,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { getServerDictionary } from "@/lib/i18n/server";

/**
 * Settings hub — Owner only (the layout enforces settings.manage).
 * One small card per section, like other platforms' settings: tap a
 * card to open that section on its own page. There is no
 * delete-pharmacy control: an organization is closed (status), never
 * deleted.
 */
export default async function SettingsPage() {
  const t = await getServerDictionary();

  const items = [
    {
      href: "/settings/profile",
      icon: Building2,
      title: t.pages.settings.profileTitle,
      description: t.pages.settings.profileDescription,
    },
    {
      href: "/settings/account",
      icon: User,
      title: t.pages.settings.accountTitle,
      description: t.pages.settings.accountDescription,
    },
    {
      href: "/settings/password",
      icon: KeyRound,
      title: t.pages.settings.changePasswordTitle,
      description: t.pages.settings.changePasswordDescription,
    },
    {
      href: "/settings/preferences",
      icon: Languages,
      title: t.pages.settings.preferencesTitle,
      description: t.pages.settings.preferencesDescription,
    },
    {
      href: "/settings/subscription",
      icon: CreditCard,
      title: t.subscription.title,
      description: t.pages.settings.subscriptionDescription,
    },
    {
      href: "/settings/manage",
      icon: FolderCog,
      title: t.pages.settings.manageTitle,
      description: t.pages.settings.manageDescription,
    },
    {
      href: "/settings/invoice",
      icon: Receipt,
      title: t.pages.settings.invoiceTitle,
      description: t.pages.settings.invoiceDescription,
    },
  ];

  return (
    <div>
      <PageHeader
        title={t.pages.settings.title}
        description={t.pages.settings.description}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        {items.map((item) => (
          <Link key={item.href} href={item.href}>
            <Card className="h-full transition-all hover:-translate-y-0.5 hover:border-brand-600 hover:shadow-lg">
              <CardContent className="flex items-center gap-4 pt-6">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
                  <item.icon className="size-5" aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">{item.title}</span>
                  <span className="mt-0.5 block text-sm text-muted-foreground">
                    {item.description}
                  </span>
                </span>
                <ChevronRight
                  className="size-5 shrink-0 text-muted-foreground"
                  aria-hidden="true"
                />
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
