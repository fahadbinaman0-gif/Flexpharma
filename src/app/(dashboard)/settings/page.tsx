import type { ComponentType } from "react";
import {
  Building2,
  CreditCard,
  FolderCog,
  KeyRound,
  LogOut,
  Receipt,
  User,
} from "lucide-react";
import { LanguageMark } from "@/components/layout/language-mark";
import { Card, CardContent } from "@/components/ui/card";
import { HubLinkCard } from "@/components/layout/hub-link-card";
import { PageHeader } from "@/components/layout/page-header";
import { getServerDictionary } from "@/lib/i18n/server";
import { signOutAction } from "@/lib/server/auth-actions";

/**
 * Settings hub — Owner only (the layout enforces settings.manage).
 * One compact row per section (owner 2026-12-17: professional,
 * no description lines — icon + title + chevron only): tap a
 * row to open that section on its own page. There is no
 * delete-pharmacy control: an organization is closed (status), never
 * deleted.
 */
export default async function SettingsPage() {
  const t = await getServerDictionary();

  const items: {
    href: string;
    icon: ComponentType<{
      className?: string;
      "aria-hidden"?: boolean | "true" | "false";
    }>;
    title: string;
    /** Text-size class for a text mark icon (LanguageMark); lucide
     * icons use size-5. */
    iconClassName?: string;
  }[] = [
    {
      href: "/settings/profile",
      icon: Building2,
      title: t.pages.settings.profileTitle,
    },
    {
      href: "/settings/account",
      icon: User,
      title: t.pages.settings.accountTitle,
    },
    {
      href: "/settings/password",
      icon: KeyRound,
      title: t.pages.settings.changePasswordTitle,
    },
    {
      href: "/settings/preferences",
      icon: LanguageMark,
      iconClassName: "size-5",
      title: t.pages.settings.preferencesTitle,
    },
    {
      href: "/settings/subscription",
      icon: CreditCard,
      title: t.subscription.title,
    },
    {
      href: "/settings/manage",
      icon: FolderCog,
      title: t.pages.settings.manageTitle,
    },
    {
      href: "/settings/invoice",
      icon: Receipt,
      title: t.pages.settings.invoiceTitle,
    },
  ];

  return (
    <div>
      <PageHeader title={t.pages.settings.title} />
      <div className="grid gap-3 sm:grid-cols-2">
        {items.map((item) => (
          <HubLinkCard
            key={item.href}
            href={item.href}
            icon={item.icon}
            iconClassName={item.iconClassName}
            title={item.title}
          />
        ))}
      </div>
      {/*
        Sign out lives here for the Owner (user, 2026-12-08): log out
        left the top bar, and the freed space is the connection badge.
        Manager and Staff never reach this page — their sign-out is
        at the bottom of the sidebar.
      */}
      <form action={signOutAction} className="mt-3">
        <button type="submit" className="w-full text-left">
          <Card className="transition-all hover:-translate-y-0.5 hover:border-red-600 hover:shadow-lg active:translate-y-0">
            <CardContent className="flex items-center gap-3.5 p-4">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-red-50 text-red-700">
                <LogOut className="size-5" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1 truncate text-[15px] font-medium">
                {t.common.logout}
              </span>
            </CardContent>
          </Card>
        </button>
      </form>
    </div>
  );
}
