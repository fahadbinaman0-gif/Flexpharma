/**
 * Header notification alerts (owner request 2026-12-17): the bell
 * beside the profile lists what needs attention right now — low
 * stock, expiry, dues, refills, today's appointments, subscription
 * warnings. Pure types + shaping here; the server action in
 * src/lib/server/notification-actions.ts fills the counts from the
 * same queries the dashboard/pages already use.
 *
 * No read/unread table: the badge is simply how many alert kinds
 * are active right now. An alert disappears when the underlying
 * problem is fixed (stock added, due collected, …).
 */

export type NotificationKind =
  | "lowStock"
  | "expiry"
  | "dues"
  | "refills"
  | "appointments"
  | "subscription";

export type HeaderNotification = {
  kind: NotificationKind;
  /** How many items the alert covers (medicines, customers, …). */
  count: number;
  /** Money involved where it matters (dues total), in taka. */
  amount?: number;
  /** Where tapping the alert goes. */
  href: string;
};

/** Fixed display order: stock first, subscription last. */
export const NOTIFICATION_ORDER: NotificationKind[] = [
  "lowStock",
  "expiry",
  "dues",
  "refills",
  "appointments",
  "subscription",
];

/** Drop empty alerts and sort into the fixed order. */
export function shapeNotifications(
  alerts: HeaderNotification[],
): HeaderNotification[] {
  return alerts
    .filter((alert) => alert.count > 0)
    .sort(
      (a, b) =>
        NOTIFICATION_ORDER.indexOf(a.kind) -
        NOTIFICATION_ORDER.indexOf(b.kind),
    );
}
