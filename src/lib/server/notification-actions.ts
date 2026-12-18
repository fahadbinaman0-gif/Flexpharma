"use server";

import { todayDhakaISO } from "@/lib/dates";
import {
  shapeNotifications,
  type HeaderNotification,
} from "@/lib/notifications";
import { isRefillDue, refillStatus } from "@/lib/prescriptions";
import { subscriptionEnforcement } from "@/lib/subscriptions/plans";
import { listAppointments } from "@/lib/server/appointments";
import { getActiveMembershipForUser } from "@/lib/server/membership";
import {
  getModuleAccess,
  resolveModuleAccess,
} from "@/lib/server/module-access";
import type { Permission } from "@/lib/server/permissions";
import { listPrescriptions } from "@/lib/server/prescriptions";
import { getExpiry, getStockSummary } from "@/lib/server/reports";
import { getMySubscription } from "@/lib/server/subscriptions";
import { createClient } from "@/lib/supabase/server";

/**
 * Header bell alerts (owner request 2026-12-17). One light read
 * per alert kind, each gated by the same module permission as its
 * page — a role never sees an alert for a module switched off for
 * them. Every source is best-effort: a failed query drops that
 * alert instead of breaking the header. No cost/margin data is
 * included, so Owner-only cost rules are untouched.
 */
export async function getHeaderNotifications(): Promise<
  HeaderNotification[]
> {
  const membership = await getActiveMembershipForUser();
  if (!membership) return [];
  const overrides = await getModuleAccess(
    membership.organization_id,
    membership.role,
  );
  const can = (permission: Permission) =>
    resolveModuleAccess(membership.role, permission, overrides);
  const today = todayDhakaISO();

  const jobs: Promise<HeaderNotification | null>[] = [];

  // Low / out of stock + expiry — same summary RPCs as the
  // dashboard KPI (reports.view roles only).
  if (can("reports.view")) {
    jobs.push(
      (async () => {
        const [stock, expiring] = await Promise.all([
          getStockSummary(null),
          getExpiry(null, "30"),
        ]);
        const alerts: HeaderNotification[] = [
          {
            kind: "lowStock",
            count: stock.low_stock + stock.out_of_stock,
            href: "/inventory?status=attention",
          },
          {
            kind: "expiry",
            count: stock.expired + expiring.length,
            href: "/inventory?status=attention",
          },
        ];
        return alerts as unknown as HeaderNotification;
      })().catch(() => null),
    );
  }

  // Outstanding dues — customer_balances RPC only (no sales scan).
  if (can("customers.manage")) {
    jobs.push(
      (async () => {
        const supabase = await createClient();
        const { data } = await supabase.rpc("customer_balances", {
          p_organization_id: membership.organization_id,
        });
        const owing = (data ?? []).filter((row) => row.outstanding > 0);
        return {
          kind: "dues" as const,
          count: owing.length,
          amount: owing.reduce((sum, row) => sum + row.outstanding, 0),
          href: "/debtors",
        };
      })().catch(() => null),
    );
  }

  // Prescription refills due (overdue / today / within 3 days).
  if (can("prescriptions.manage")) {
    jobs.push(
      (async () => {
        const { rows } = await listPrescriptions();
        const count = rows.filter((row) =>
          isRefillDue(refillStatus(row.refill_due_date, today)),
        ).length;
        return { kind: "refills" as const, count, href: "/prescriptions" };
      })().catch(() => null),
    );
  }

  // Appointments scheduled for today (Dhaka date).
  if (can("appointments.manage")) {
    jobs.push(
      (async () => {
        const { rows } = await listAppointments();
        const count = rows.filter(
          (row) =>
            row.status === "scheduled" &&
            new Date(row.appointment_at).toLocaleDateString("en-CA", {
              timeZone: "Asia/Dhaka",
            }) === today,
        ).length;
        return {
          kind: "appointments" as const,
          count,
          href: "/appointments",
        };
      })().catch(() => null),
    );
  }

  // Subscription grace/locked — the layout already banners this;
  // the bell repeats it so it is findable from anywhere.
  jobs.push(
    (async () => {
      const subscription = await getMySubscription();
      const enforcement = subscriptionEnforcement(subscription, new Date());
      const warn =
        enforcement.state === "grace" || enforcement.state === "locked";
      return {
        kind: "subscription" as const,
        count: warn ? 1 : 0,
        href: "/settings/subscription",
      };
    })().catch(() => null),
  );

  const settled = await Promise.all(jobs);
  const alerts = settled.flatMap((item) =>
    item === null ? [] : Array.isArray(item) ? item : [item],
  );
  return shapeNotifications(alerts);
}
