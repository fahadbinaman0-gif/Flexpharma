import {
  BadgeCheck,
  CalendarClock,
  ScrollText,
  Settings,
  X,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { AdminEmpty } from "@/components/admin/admin-ui";
import { listPlatformAuditLog } from "@/lib/server/platform-admin";
import { formatDateTimeBD } from "@/lib/dates";
import { formatBDT } from "@/lib/money";
import { cn } from "@/lib/utils";

/**
 * Developer Panel — Audit log (professional pass, owner
 * 2026-12-19). Card rows, newest first, latest 100.
 */
export default async function AdminAuditPage() {
  const rows = await listPlatformAuditLog(100);

  return (
    <div>
      <PageHeader
        title="Audit log"
        description="Every platform-admin action, newest first."
      />

      {rows.length === 0 ? (
        <AdminEmpty>No admin actions recorded yet.</AdminEmpty>
      ) : (
        <div className="space-y-3">
          {rows.map((row) => {
            const meta = actionMeta(row.action);
            return (
              <Card key={row.id}>
                <CardContent className="flex items-start gap-3 p-4">
                  <span
                    className={cn(
                      "flex size-10 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset",
                      meta.className,
                    )}
                  >
                    <meta.icon className="size-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold leading-snug">
                      {meta.label}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {formatDetails(row.details)}
                    </p>
                    <p className="mt-1 truncate text-xs text-muted-foreground">
                      {row.actor_email ?? "—"} ·{" "}
                      {formatDateTimeBD(row.created_at)}
                    </p>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

function actionMeta(action: string) {
  switch (action) {
    case "subscription_payment.verified":
      return {
        label: "Payment verified",
        icon: BadgeCheck,
        className:
          "bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-900",
      };
    case "subscription_payment.rejected":
      return {
        label: "Payment rejected",
        icon: X,
        className:
          "bg-red-50 text-red-700 ring-red-200 dark:bg-red-950/60 dark:text-red-300 dark:ring-red-900",
      };
    case "platform_setting.updated":
      return {
        label: "Setting changed",
        icon: Settings,
        className:
          "bg-brand-50 text-brand-700 ring-brand-100 dark:bg-brand-950/60 dark:text-brand-300 dark:ring-brand-900",
      };
    case "subscription_end_changed":
      return {
        label: "End date changed",
        icon: CalendarClock,
        className:
          "bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-900",
      };
    default:
      return {
        label: action,
        icon: ScrollText,
        className: "bg-muted text-muted-foreground ring-border",
      };
  }
}

function formatDetails(details: Record<string, unknown> | null): string {
  if (!details) return "—";
  const plan = details.plan;
  const amount = details.amount;
  if (typeof plan === "string" && typeof amount === "number") {
    const method = typeof details.method === "string" ? ` · ${details.method}` : "";
    const trx = typeof details.trx_id === "string" ? ` · ${details.trx_id}` : "";
    return `${plan} · ${formatBDT(amount)}${method}${trx}`;
  }
  if (typeof details.key === "string" && details.value !== undefined) {
    return `${details.key} = ${String(details.value)}`;
  }
  if (typeof details.new_end === "string") {
    return `New end ${formatDateTimeBD(details.new_end)}`;
  }
  return JSON.stringify(details);
}
