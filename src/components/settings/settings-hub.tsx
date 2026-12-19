import type { ComponentType, ReactNode } from "react";
import {
  Building2,
  CreditCard,
  FolderCog,
  KeyRound,
  Receipt,
  User,
} from "lucide-react";
import { LanguageMark } from "@/components/layout/language-mark";
import { HubLinkCard } from "@/components/layout/hub-link-card";
import { SettingsLogoutRow } from "@/components/settings/settings-logout-row";
import { PageHeader } from "@/components/layout/page-header";
import type { Dictionary, Locale } from "@/lib/i18n/dictionary";

type HubItem = {
  href: string;
  icon: ComponentType<{
    className?: string;
    "aria-hidden"?: boolean | "true" | "false";
  }>;
  iconClassName?: string;
  title: string;
  /** Short real data only (plan name, language) — never a description. */
  value?: ReactNode;
  variant?: "default" | "featured";
  className?: string;
};

function GroupHeading({ children }: { children: ReactNode }) {
  return (
    <h2 className="mb-2 mt-6 text-xs font-semibold uppercase tracking-wider text-muted-foreground first:mt-0">
      {children}
    </h2>
  );
}

/**
 * Settings hub presentation (owner, 2026-12-19: cards more
 * professional) — grouped sections (Pharmacy / Account), the
 * Subscription card featured with the real plan name as its chip,
 * Preferences chip shows the current language. No description
 * lines. The page supplies the real values; a missing value just
 * drops its chip.
 */
export function SettingsHub({
  t,
  locale,
  planName,
  signOutAction,
}: {
  t: Dictionary;
  locale: Locale;
  planName: string | null;
  signOutAction: () => Promise<void>;
}) {
  const pharmacyItems: HubItem[] = [
    {
      href: "/settings/profile",
      icon: Building2,
      title: t.pages.settings.profileTitle,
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
  const accountItems: HubItem[] = [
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
      value: locale === "bn" ? "BN" : "EN",
    },
  ];

  const renderItems = (items: HubItem[]) => (
    <div className="grid gap-3 sm:grid-cols-2">
      {items.map((item) => (
        <HubLinkCard
          key={item.href}
          href={item.href}
          icon={item.icon}
          iconClassName={item.iconClassName}
          title={item.title}
          value={item.value}
          variant={item.variant}
          className={item.className}
        />
      ))}
    </div>
  );

  return (
    <div>
      <PageHeader title={t.pages.settings.title} />
      <HubLinkCard
        href="/settings/subscription"
        icon={CreditCard}
        title={t.subscription.title}
        value={planName ?? undefined}
        variant="featured"
        className="block"
      />
      <GroupHeading>{t.pages.settings.hubPharmacyGroup}</GroupHeading>
      {renderItems(pharmacyItems)}
      <GroupHeading>{t.pages.settings.accountSection}</GroupHeading>
      {renderItems(accountItems)}
      {/*
        Sign out lives here for the Owner (user, 2026-12-08): log out
        left the top bar, and the freed space is the connection badge.
        Manager and Staff never reach this page — their sign-out is
        at the bottom of the sidebar.
      */}
      <SettingsLogoutRow signOutAction={signOutAction} />
    </div>
  );
}
