"use client";

import { useState } from "react";
import {
  daysInMonth,
  dobPick,
  parseDateParts,
  todayDhakaISO,
  type DateParts,
} from "@/lib/dates";
import { PremiumSelect } from "@/components/ui/premium-select";

/**
 * Developer Panel — "New end date" picker, Day / Month / Year order
 * (Bangladeshi order). Replaces the native date input, which
 * showed US mm/dd/yyyy on the admin's phone (seen live 2026-12-03).
 *
 * Plain-form field (no react-hook-form here — the row is a Server
 * Action form): three dropdowns plus a hidden input carrying the
 * completed YYYY-MM-DD value under `name`, which is exactly what
 * setSubscriptionEndAction already expects — no server change. The
 * picked parts live in local state (initialised once from
 * defaultValue) and dobPick keeps half-picked parts visible: deriving
 * the dropdowns from the value alone snaps a first pick back to "—"
 * (the expiry-picker bug, 2026-12-03). The day is clamped to the
 * chosen month and year, so 31 February becomes 28 (29 leap).
 * The three selects are required, so the browser blocks an incomplete
 * submit; the hidden input is never required (a required hidden input
 * with an empty value would block submission with no visible UI).
 */
export function EndDateField({
  name,
  defaultValue,
  ariaLabel,
}: {
  name: string;
  defaultValue: string;
  ariaLabel: string;
}) {
  const [parts, setParts] = useState<DateParts>(() =>
    parseDateParts(defaultValue),
  );

  const thisYear = Number(todayDhakaISO().slice(0, 4));
  // End dates are future, but the current end may sit just behind us —
  // keep it selectable either way, plus one year back and ten forward.
  const years = Array.from(
    new Set([
      ...(parts.year ? [Number(parts.year)] : []),
      ...Array.from({ length: 12 }, (_, i) => thisYear - 1 + i),
    ]),
  ).sort((a, b) => a - b);

  const monthName = (m: number) =>
    new Intl.DateTimeFormat("en-GB", { month: "short" }).format(
      new Date(2026, m - 1, 1),
    );

  const dayCount = daysInMonth(
    Number(parts.year || thisYear),
    Number(parts.month || 1),
  );

  const apply = (change: Partial<DateParts>) => {
    setParts(dobPick(parts, change).parts);
  };

  const value =
    parts.day && parts.month && parts.year
      ? `${parts.year}-${parts.month}-${parts.day.padStart(2, "0")}`
      : "";

  const selectClass =
    "h-9 rounded-md border border-input bg-background px-2 py-1 text-sm";

  return (
    <span className="flex items-center gap-1">
      <PremiumSelect
        aria-label={`${ariaLabel} — day`}
        className={`${selectClass} w-16`}
        value={parts.day}
        onChange={(e) => apply({ day: e.target.value })}
        required
      >
        <option value="">—</option>
        {Array.from({ length: dayCount }, (_, i) => i + 1).map((d) => (
          <option key={d} value={String(d).padStart(2, "0")}>
            {d}
          </option>
        ))}
      </PremiumSelect>
      <PremiumSelect
        aria-label={`${ariaLabel} — month`}
        className={`${selectClass} w-24`}
        value={parts.month}
        onChange={(e) => apply({ month: e.target.value })}
        required
      >
        <option value="">—</option>
        {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
          <option key={m} value={String(m).padStart(2, "0")}>
            {monthName(m)}
          </option>
        ))}
      </PremiumSelect>
      <PremiumSelect
        aria-label={`${ariaLabel} — year`}
        className={`${selectClass} w-20`}
        value={parts.year}
        onChange={(e) => apply({ year: e.target.value })}
        required
      >
        <option value="">—</option>
        {years.map((y) => (
          <option key={y} value={String(y)}>
            {y}
          </option>
        ))}
      </PremiumSelect>
      <input type="hidden" name={name} value={value} readOnly />
    </span>
  );
}
