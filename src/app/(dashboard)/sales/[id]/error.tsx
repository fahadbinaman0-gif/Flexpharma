"use client";

// Sale detail + invoice error boundary. A transient load failure
// (getSale throws after its retries) lands here with a Try again
// button instead of a false 404 or the framework error page —
// the sale exists, the read just failed (owner report
// 2026-12-31: invoice had a problem, then loaded a little later).

import { useLanguage } from "@/lib/i18n/language-context";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export default function SaleError({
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
