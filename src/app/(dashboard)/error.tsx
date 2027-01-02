"use client";

// Dashboard error boundary (owner report 2027-01-01: a Directory
// page crash showed the framework's black "This page couldn't
// load" screen with no way back). Any page-level failure inside
// the dashboard now lands here with a plain message and a Try
// again button, inside the app shell — never the framework page.
// The sale detail segment keeps its own boundary.

import { useLanguage } from "@/lib/i18n/language-context";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export default function DashboardError({
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  const { t } = useLanguage();
  return (
    <Card>
      <CardContent className="space-y-3 pt-6 text-center">
        <p className="text-sm text-muted-foreground">
          {t.common.loadFailed}
        </p>
        <Button type="button" onClick={() => retry()}>
          {t.common.tryAgain}
        </Button>
      </CardContent>
    </Card>
  );
}
