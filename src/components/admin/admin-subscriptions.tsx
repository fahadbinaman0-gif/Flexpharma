"use client";

import { useMemo, useState } from "react";
import {
  BadgeCheck,
  Clock,
  Hourglass,
  Lock,
  Mail,
  Search,
  Store,
  TriangleAlert,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { EndDateField } from "@/components/admin/end-date-field";
import {
  AdminEmpty,
  AdminPlanChip,
  AdminSection,
  AdminStatCard,
  AdminStatusPill,
} from "@/components/admin/admin-ui";
import { cn } from "@/lib/utils";
import { formatBDT } from "@/lib/money";
import { formatDateBD } from "@/lib/dates";
import {
  ageLabel,
  expiryFraction,
  filterAdminRows,
  type AdminDisplayState,
  type AdminFilter,
} from "@/lib/admin/display";
import {
  setSubscriptionEndFormAction,
  verifySubscriptionPaymentFormAction,
} from "@/lib/server/subscription-actions";

/**
 * Developer Panel subscriptions (professional pass, owner
 * 2026-12-19): pending payments first as action cards (Verify /
 * Reject — the same server actions, only payment verification
 * changes the plan), then pharmacy cards with search + state
 * filters and the end-date control (moves only the end date, never
 * the plan — migration 0030 rule unchanged).
 */
export type AdminSubscriptionRow = {
  organization_id: string;
  pharmacy_name: string;
  owner_email: string | null;
  plan: string | null;
  status: string | null;
  displayState: AdminDisplayState;
  daysLeft: number | null;
  endLabel: string;
  endDateInput: string;
  canSetEndDate: boolean;
  searchText: string;
};

export type AdminPendingPayment = {
  payment_id: string;
  pharmacy_name: string;
  plan: string;
  amount: number;
  method: string;
  trx_id: string;
  submitted_email: string | null;
  created_at: string;
  ageDays: number;
};

const FILTERS: { key: AdminFilter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "trial", label: "Trial" },
  { key: "active", label: "Active" },
  { key: "grace", label: "Grace" },
  { key: "locked", label: "Locked" },
];

export function AdminSubscriptions({
  rows,
  pendingPayments,
}: {
  rows: AdminSubscriptionRow[];
  pendingPayments: AdminPendingPayment[];
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<AdminFilter>("all");
  const visible = useMemo(
    () => filterAdminRows(rows, query, filter),
    [rows, query, filter],
  );
  const count = (state: AdminDisplayState) =>
    rows.filter((row) => row.displayState === state).length;

  const stats = [
    {
      label: "Pharmacies on trial",
      value: String(count("trial")),
      icon: Hourglass,
      href: "/admin/subscriptions",
    },
    {
      label: "Paid & active",
      value: String(count("active")),
      icon: BadgeCheck,
      href: "/admin/subscriptions",
    },
    {
      label: "In grace",
      value: String(count("grace")),
      icon: TriangleAlert,
      href: "/admin/subscriptions",
      alert: count("grace") > 0,
    },
    {
      label: "Locked",
      value: String(count("locked")),
      icon: Lock,
      href: "/admin/subscriptions",
      alert: count("locked") > 0,
    },
  ];

  return (
    <div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((stat) => (
          <AdminStatCard key={stat.label} {...stat} />
        ))}
      </div>

      <AdminSection title="Pending payments" count={pendingPayments.length}>
        {pendingPayments.length === 0 ? (
          <AdminEmpty>No payments waiting for verification.</AdminEmpty>
        ) : (
          <div className="space-y-3">
            {pendingPayments.map((payment) => (
              <Card
                key={payment.payment_id}
                className="border-amber-300 dark:border-amber-900"
              >
                <CardContent className="p-4">
                  <div className="flex items-start gap-3">
                    <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700 ring-1 ring-inset ring-amber-200 dark:bg-amber-900/60 dark:text-amber-300 dark:ring-amber-800">
                      <Clock className="size-5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[15px] font-semibold leading-snug">
                        {payment.pharmacy_name}
                      </p>
                      <p className="text-xs capitalize text-muted-foreground">
                        {payment.method} · {payment.trx_id} ·{" "}
                        {formatDateBD(payment.created_at)} ·{" "}
                        <span
                          className={
                            payment.ageDays >= 2
                              ? "font-semibold text-amber-700 dark:text-amber-300"
                              : undefined
                          }
                        >
                          {ageLabel(payment.ageDays)}
                        </span>
                      </p>
                      {payment.submitted_email ? (
                        <p className="flex items-center gap-1 truncate text-xs text-muted-foreground">
                          <Mail className="size-3.5 shrink-0" aria-hidden="true" />
                          <span className="truncate">
                            {payment.submitted_email}
                          </span>
                        </p>
                      ) : null}
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-lg font-bold leading-tight tabular-nums">
                        {formatBDT(payment.amount)}
                      </p>
                      <AdminPlanChip plan={payment.plan} />
                    </div>
                  </div>
                  <div className="mt-3 flex gap-2">
                    <form
                      action={verifySubscriptionPaymentFormAction.bind(
                        null,
                        payment.payment_id,
                        true,
                      )}
                      className="flex-1"
                    >
                      <Button type="submit" className="w-full">
                        <BadgeCheck className="size-4" aria-hidden="true" />
                        Verify
                      </Button>
                    </form>
                    <form
                      action={verifySubscriptionPaymentFormAction.bind(
                        null,
                        payment.payment_id,
                        false,
                      )}
                      className="flex-1"
                    >
                      <Button
                        type="submit"
                        variant="destructive"
                        className="w-full"
                      >
                        <X className="size-4" aria-hidden="true" />
                        Reject
                      </Button>
                    </form>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </AdminSection>

      <AdminSection title="Pharmacies" count={rows.length}>
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search name or owner email…"
            aria-label="Search subscriptions"
            className="pl-9"
          />
        </div>
        <div className="mt-3 flex gap-1.5 overflow-x-auto pb-1">
          {FILTERS.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setFilter(item.key)}
              aria-pressed={filter === item.key}
              className={cn(
                "shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold ring-1 ring-inset transition",
                filter === item.key
                  ? "bg-brand-700 text-white ring-brand-700"
                  : "bg-background text-muted-foreground ring-border hover:text-foreground",
              )}
            >
              {item.label} ·{" "}
              {item.key === "all" ? rows.length : count(item.key)}
            </button>
          ))}
        </div>

        <div className="mt-3 space-y-3">
          {visible.length === 0 ? (
            <AdminEmpty>
              {rows.length === 0
                ? "No pharmacies yet."
                : "No pharmacy matches this search."}
            </AdminEmpty>
          ) : (
            visible.map((row) => (
              <Card key={row.organization_id}>
                <CardContent className="p-4">
                  <div className="flex items-start gap-3">
                    <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-brand-50 to-brand-100/70 text-brand-700 ring-1 ring-inset ring-brand-100 dark:from-brand-950/80 dark:to-brand-900/50 dark:text-brand-300 dark:ring-brand-900">
                      <Store className="size-5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[15px] font-semibold leading-snug">
                        {row.pharmacy_name}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {row.owner_email ?? "—"}
                      </p>
                    </div>
                    <AdminStatusPill
                      state={row.displayState}
                      daysLeft={row.daysLeft}
                    />
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-muted-foreground">
                    <AdminPlanChip plan={row.plan} />
                    <span>{row.endLabel}</span>
                    {row.daysLeft != null &&
                    row.displayState !== "locked" ? (
                      <span className="font-semibold text-foreground">
                        {row.daysLeft} {row.daysLeft === 1 ? "day" : "days"}{" "}
                        left
                      </span>
                    ) : null}
                  </div>
                  <div
                    className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted"
                    role="img"
                    aria-label={
                      row.daysLeft != null
                        ? `${row.daysLeft} days left`
                        : row.endLabel
                    }
                  >
                    <div
                      className={cn(
                        "h-full rounded-full",
                        row.displayState === "locked"
                          ? "bg-red-500"
                          : row.displayState === "grace" ||
                              (row.daysLeft != null && row.daysLeft <= 7)
                            ? "bg-amber-500"
                            : "bg-emerald-500",
                      )}
                      style={{
                        width: `${Math.max(
                          row.displayState === "locked" ? 100 : 4,
                          Math.round(
                            expiryFraction(row.displayState, row.daysLeft) *
                              100,
                          ),
                        )}%`,
                      }}
                    />
                  </div>
                  {row.canSetEndDate ? (
                    <form
                      action={setSubscriptionEndFormAction.bind(
                        null,
                        row.organization_id,
                      )}
                      className="mt-3 flex flex-wrap items-center gap-2 border-t pt-3"
                    >
                      <span className="shrink-0 text-xs font-medium text-muted-foreground">
                        New end date
                      </span>
                      <EndDateField
                        name="newEndDate"
                        ariaLabel={`New end date for ${row.pharmacy_name}`}
                        defaultValue={row.endDateInput}
                      />
                      <Button type="submit" size="sm" className="shrink-0">
                        Save
                      </Button>
                    </form>
                  ) : null}
                </CardContent>
              </Card>
            ))
          )}
        </div>
      </AdminSection>
    </div>
  );
}
