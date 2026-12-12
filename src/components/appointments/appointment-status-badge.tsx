import { Badge } from "@/components/ui/badge";
import type { Dictionary } from "@/lib/i18n/dictionary";
import type { AppointmentStatus } from "@/lib/appointments";

/**
 * Status pill, shared by the list and the detail page. Overdue
 * (still scheduled, time passed) is loud — the shopkeeper should
 * act; done is quiet-positive; cancelled / did-not-come stay muted.
 */
export function AppointmentStatusBadge({
  status,
  overdue,
  labels,
}: {
  status: AppointmentStatus;
  overdue: boolean;
  labels: Dictionary["appointments"];
}) {
  if (overdue) {
    return <Badge variant="destructive">{labels.overdue}</Badge>;
  }
  switch (status) {
    case "scheduled":
      return (
        <Badge className="border-transparent bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200">
          {labels.statusScheduled}
        </Badge>
      );
    case "done":
      return (
        <Badge className="border-transparent bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200">
          {labels.statusDone}
        </Badge>
      );
    case "cancelled":
      return <Badge variant="muted">{labels.statusCancelled}</Badge>;
    case "no_show":
      return <Badge variant="muted">{labels.statusNoShow}</Badge>;
  }
}
