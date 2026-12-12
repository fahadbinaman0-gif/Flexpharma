import { Badge } from "@/components/ui/badge";
import type { Dictionary } from "@/lib/i18n/dictionary";
import type { RefillStatus } from "@/lib/prescriptions";

/**
 * Refill status pill, shared by the list and the detail page.
 * Overdue/today are loud (the shopkeeper should act), soon is a
 * warning, upcoming/none stay quiet.
 */
export function RefillBadge({
  status,
  labels,
}: {
  status: RefillStatus;
  labels: Dictionary["prescriptions"];
}) {
  switch (status.kind) {
    case "overdue": {
      const days = Math.abs(status.daysUntil);
      return (
        <Badge variant="destructive">
          {days === 1
            ? labels.overdueOne
            : labels.overdue.replace("{days}", String(days))}
        </Badge>
      );
    }
    case "today":
      return <Badge variant="destructive">{labels.dueToday}</Badge>;
    case "soon":
      return (
        <Badge className="border-transparent bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200">
          {status.daysUntil === 1
            ? labels.dueInOneDay
            : labels.dueInDays.replace("{days}", String(status.daysUntil))}
        </Badge>
      );
    case "upcoming":
      return (
        <Badge variant="muted">
          {labels.dueInDays.replace("{days}", String(status.daysUntil))}
        </Badge>
      );
    case "none":
      return <Badge variant="muted">{labels.noRefillDate}</Badge>;
  }
}
