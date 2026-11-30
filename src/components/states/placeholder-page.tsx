"use client";

import type { LucideIcon } from "lucide-react";
import { Clock3 } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useLanguage } from "@/lib/i18n/language-context";

/**
 * Placeholder screen for a module that arrives in a later phase.
 * Shows what will be built — with no fake data and no working actions.
 * The only action is disabled and labelled with its phase.
 */
export function PlaceholderPage({
  icon: Icon,
  title,
  subtitle,
  phase,
  items,
  actionLabel,
}: {
  icon: LucideIcon;
  title: string;
  subtitle: string;
  phase: number;
  items: readonly string[];
  actionLabel: string;
}) {
  const { t } = useLanguage();

  return (
    <div>
      <PageHeader
        title={title}
        description={subtitle}
        actions={
          <Badge variant="secondary" className="gap-1.5">
            <Clock3 className="size-3.5" aria-hidden="true" />
            {t.placeholder.badge} · {t.common.phaseLabel} {phase}
          </Badge>
        }
      />

      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Icon className="size-5 text-brand-700" aria-hidden="true" />
              {t.placeholder.whatWillBeHere}
            </CardTitle>
            <CardDescription>{t.placeholder.intro}</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-muted-foreground">
              {items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>{t.common.comingSoon}</CardTitle>
            <CardDescription>
              {t.common.phaseLabel} {phase} · {t.placeholder.intro}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button disabled className="w-full" title={`${actionLabel} — ${t.common.phaseLabel} ${phase}`}>
              {actionLabel} · {t.common.phaseLabel} {phase}
            </Button>
            <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
              {t.placeholder.intro}
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
