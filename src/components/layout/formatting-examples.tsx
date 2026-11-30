"use client";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useLanguage } from "@/lib/i18n/language-context";
import { formatBDT } from "@/lib/money";
import { formatDateTimeBD } from "@/lib/dates";

/**
 * Live BDT / Asia-Dhaka formatting examples.
 *
 * Rendered behind a <Suspense> boundary (see the dashboard page): with
 * Cache Components enabled, `new Date()` must not be evaluated during
 * prerender — this component renders on the client per visit instead.
 * The values shown are formatting examples, not business data.
 */
export function FormattingExamples() {
  const { locale } = useLanguage();
  const now = new Date();

  return (
    <Card>
      <CardHeader>
        <CardTitle>BDT · Asia/Dhaka</CardTitle>
        <CardDescription>
          Live formatting examples from the Phase 1 helpers — not business data.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <dl className="space-y-3 text-sm">
          <div className="flex items-center justify-between gap-4">
            <dt className="text-muted-foreground">1,250.00 BDT</dt>
            <dd className="font-semibold">{formatBDT(1250, locale)}</dd>
          </div>
          <div className="flex items-center justify-between gap-4">
            <dt className="text-muted-foreground">1,250.00 BDT (বাংলা)</dt>
            <dd className="font-semibold">{formatBDT("1250", "bn")}</dd>
          </div>
          <div className="flex items-center justify-between gap-4">
            <dt className="text-muted-foreground">Now, Dhaka time</dt>
            <dd className="font-semibold">{formatDateTimeBD(now, locale)}</dd>
          </div>
          <div className="flex items-center justify-between gap-4">
            <dt className="text-muted-foreground">Now, Dhaka time (বাংলা)</dt>
            <dd className="font-semibold">{formatDateTimeBD(now, "bn")}</dd>
          </div>
        </dl>
      </CardContent>
    </Card>
  );
}
