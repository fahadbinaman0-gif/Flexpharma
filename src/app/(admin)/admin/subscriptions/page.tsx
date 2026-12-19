import { PageHeader } from "@/components/layout/page-header";
import { AdminSubscriptions } from "@/components/admin/admin-subscriptions";
import {
  annotateSubscriptions,
  listSubscriptionPayments,
  listSubscriptions,
} from "@/lib/server/platform-admin";
import { formatDateBD } from "@/lib/dates";
import { ageDays } from "@/lib/admin/display";

/**
 * Developer Panel — Subscriptions (professional pass, owner
 * 2026-12-19). Pending manual payments first (Verify / Reject —
 * only payment verification changes the plan), then pharmacy cards
 * with search, state filters and the end-date control (moves only
 * the end date, never the plan; 23:59:59 Dhaka, audit-logged).
 */

/** A timestamptz as a YYYY-MM-DD date-input value in Dhaka time. */
function toDhakaDateInput(value: string | null): string {
  if (!value) return "";
  return new Date(value).toLocaleDateString("en-CA", {
    timeZone: "Asia/Dhaka",
  });
}

export default async function AdminSubscriptionsPage() {
  const [subscriptions, pendingPayments] = await Promise.all([
    listSubscriptions(),
    listSubscriptionPayments("pending"),
  ]);
  const rows = annotateSubscriptions(subscriptions).map((row) => ({
    organization_id: row.organization_id,
    pharmacy_name: row.pharmacy_name,
    owner_email: row.owner_email,
    plan: row.plan,
    status: row.status,
    displayState: row.displayState,
    daysLeft: row.daysLeft,
    endLabel:
      row.status === "trial" && row.trial_ends_at
        ? `Trial until ${formatDateBD(row.trial_ends_at)}`
        : row.current_period_end
          ? `Paid until ${formatDateBD(row.current_period_end)}`
          : "No end date",
    endDateInput: toDhakaDateInput(
      row.status === "trial" ? row.trial_ends_at : row.current_period_end,
    ),
    canSetEndDate: row.status === "trial" || row.status === "active",
    searchText: `${row.pharmacy_name} ${row.owner_email ?? ""}`,
  }));

  return (
    <div>
      <PageHeader
        title="Subscriptions"
        description="Verify a payment only after checking the real money received."
      />
      <AdminSubscriptions
        rows={rows}
        pendingPayments={pendingPayments.map((payment) => ({
          ...payment,
          ageDays: ageDays(payment.created_at, new Date()),
        }))}
      />
    </div>
  );
}
