"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  Building2,
  CalendarDays,
  ChevronDown,
  Mail,
  MapPin,
  Phone,
  Search,
  Store,
  Users,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { formatDateBD } from "@/lib/dates";
import {
  filterAdminRows,
  type AdminDisplayState,
  type AdminFilter,
} from "@/lib/admin/display";
import {
  AdminEmpty,
  AdminPlanChip,
  AdminStatusPill,
} from "@/components/admin/admin-ui";

/**
 * Developer Panel pharmacy list (professional pass, owner
 * 2026-12-19): phone-friendly card rows instead of the wide table,
 * with search (name / owner / email / phone) and state filter chips
 * over the rows the page already fetched — no extra round trip.
 */
export type AdminPharmacyRow = {
  organization_id: string;
  pharmacy_name: string;
  phone: string;
  address: string | null;
  created_at: string;
  owner_name: string | null;
  owner_email: string | null;
  branch_count: number;
  member_count: number;
  plan: string | null;
  displayState: AdminDisplayState;
  daysLeft: number | null;
  searchText: string;
};

const FILTERS: { key: AdminFilter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "trial", label: "Trial" },
  { key: "active", label: "Active" },
  { key: "grace", label: "Grace" },
  { key: "locked", label: "Locked" },
];

export function AdminPharmacyList({ rows }: { rows: AdminPharmacyRow[] }) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<AdminFilter>("all");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const visible = useMemo(
    () => filterAdminRows(rows, query, filter),
    [rows, query, filter],
  );
  const countFor = (key: AdminFilter) =>
    key === "all"
      ? rows.length
      : rows.filter((row) => row.displayState === key).length;

  return (
    <div>
      <div className="relative">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search name, owner, email, phone…"
          aria-label="Search pharmacies"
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
            {item.label} · {countFor(item.key)}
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
                <button
                  type="button"
                  aria-expanded={expandedId === row.organization_id}
                  onClick={() =>
                    setExpandedId((current) =>
                      current === row.organization_id
                        ? null
                        : row.organization_id,
                    )
                  }
                  className="block w-full text-left"
                >
                <div className="flex items-start gap-3">
                  <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-brand-50 to-brand-100/70 text-brand-700 ring-1 ring-inset ring-brand-100 dark:from-brand-950/80 dark:to-brand-900/50 dark:text-brand-300 dark:ring-brand-900">
                    <Store className="size-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-semibold leading-snug">
                      {row.pharmacy_name}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {row.owner_name ?? "—"}
                      {row.address ? ` · ${row.address}` : ""}
                    </p>
                  </div>
                  <AdminStatusPill
                    state={row.displayState}
                    daysLeft={row.daysLeft}
                  />
                  <ChevronDown
                    className={cn(
                      "mt-1 size-4 shrink-0 text-muted-foreground transition",
                      expandedId === row.organization_id && "rotate-180",
                    )}
                    aria-hidden="true"
                  />
                </div>
                </button>
                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
                  <AdminPlanChip plan={row.plan} />
                  {row.owner_email ? (
                    <span className="flex min-w-0 items-center gap-1">
                      <Mail className="size-3.5 shrink-0" aria-hidden="true" />
                      <span className="truncate">{row.owner_email}</span>
                    </span>
                  ) : null}
                  <span className="flex items-center gap-1">
                    <Phone className="size-3.5" aria-hidden="true" />
                    {row.phone}
                  </span>
                  <span className="flex items-center gap-1">
                    <Building2 className="size-3.5" aria-hidden="true" />
                    {row.branch_count}{" "}
                    {row.branch_count === 1 ? "branch" : "branches"}
                  </span>
                  <span className="flex items-center gap-1">
                    <Users className="size-3.5" aria-hidden="true" />
                    {row.member_count}{" "}
                    {row.member_count === 1 ? "member" : "members"}
                  </span>
                  <span>Joined {formatDateBD(row.created_at)}</span>
                </div>
                {expandedId === row.organization_id ? (
                  <div className="mt-3 space-y-2 border-t pt-3 text-sm">
                    <p className="flex items-center gap-2">
                      <Users className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                      Owner: {row.owner_name ?? "—"}
                    </p>
                    {row.address ? (
                      <p className="flex items-center gap-2">
                        <MapPin className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                        {row.address}
                      </p>
                    ) : null}
                    <p className="flex items-center gap-2">
                      <CalendarDays className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                      Joined {formatDateBD(row.created_at)} · {row.branch_count}{" "}
                      {row.branch_count === 1 ? "branch" : "branches"} ·{" "}
                      {row.member_count}{" "}
                      {row.member_count === 1 ? "member" : "members"}
                    </p>
                    <div className="flex flex-wrap gap-2 pt-1">
                      <a
                        href={`tel:${row.phone}`}
                        className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-3 py-1.5 text-xs font-semibold text-brand-700 ring-1 ring-inset ring-brand-100 dark:bg-brand-950/60 dark:text-brand-300 dark:ring-brand-900"
                      >
                        <Phone className="size-3.5" aria-hidden="true" />
                        Call
                      </a>
                      {row.owner_email ? (
                        <a
                          href={`mailto:${row.owner_email}`}
                          className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-3 py-1.5 text-xs font-semibold text-brand-700 ring-1 ring-inset ring-brand-100 dark:bg-brand-950/60 dark:text-brand-300 dark:ring-brand-900"
                        >
                          <Mail className="size-3.5" aria-hidden="true" />
                          Email owner
                        </a>
                      ) : null}
                      <Link
                        href="/admin/subscriptions"
                        className="inline-flex items-center gap-1.5 rounded-full bg-brand-700 px-3 py-1.5 text-xs font-semibold text-white"
                      >
                        Subscription
                      </Link>
                    </div>
                  </div>
                ) : null}
              </CardContent>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
