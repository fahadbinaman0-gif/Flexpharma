"use client";

import { useState } from "react";
import { useLanguage } from "@/lib/i18n/language-context";
import {
  daysInMonth,
  dobPick,
  parseDateParts,
  todayDhakaISO,
  type DateParts,
} from "@/lib/dates";
import { PremiumSelect } from "@/components/ui/premium-select";

/**
 * Expiry date picker — Day / Month / Year, in that order (the
 * Bangladeshi order). The native <input type="date"> showed US
 * mm/dd/yyyy on the user's phone (Add stock card, 2026-12-04), so
 * the field is three dropdowns instead — the same fix the date of
 * birth field already uses, and the same reason. The value stays
 * the YYYY-MM-DD string the validation and the server action
 * already expect. Days are clamped to the chosen month and year,
 * so 31 February can never be picked. Any part blank means no
 * date ("").
 *
 * Years run from this year to 15 years ahead (a batch expiry is
 * always in the future), where the birth field runs 101 years
 * back. The picked parts live in local state (initialised from
 * the form value once) and only the completed value is reported
 * up: a half-picked date must stay visible in the dropdowns, and
 * deriving them from the value alone snaps a first pick back
 * to "—". The dialog remounts on every open, so the parts start
 * blank with each fresh form.
 */
export function ExpiryDateField({
  id,
  value,
  onChange,
  ariaInvalid,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  ariaInvalid?: boolean;
}) {
  const { locale, t } = useLanguage();
  const settings = t.pages.settings;

  const [parts, setParts] = useState<DateParts>(() =>
    parseDateParts(value),
  );

  const thisYear = Number(todayDhakaISO().slice(0, 4));
  const years = Array.from({ length: 16 }, (_, i) => thisYear + i);

  const monthTag = locale === "bn" ? "bn-BD" : "en-GB";
  const monthName = (m: number) =>
    new Intl.DateTimeFormat(monthTag, { month: "short" }).format(
      new Date(2026, m - 1, 1),
    );

  const maxDay =
    parts.month && parts.year
      ? daysInMonth(Number(parts.year), Number(parts.month))
      : 31;
  const days = Array.from({ length: maxDay }, (_, i) => i + 1);

  const apply = (change: Partial<DateParts>) => {
    const next = dobPick(parts, change);
    setParts(next.parts);
    onChange(next.value);
  };

  const selectClass =
    "flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm";

  return (
    <div className="flex gap-2">
      <PremiumSelect
        id={id}
        aria-label={settings.day}
        aria-invalid={ariaInvalid}
        className={selectClass}
        value={parts.day}
        onChange={(e) => apply({ day: e.target.value })}
      >
        <option value="">—</option>
        {days.map((d) => (
          <option key={d} value={String(d).padStart(2, "0")}>
            {d}
          </option>
        ))}
      </PremiumSelect>
      <PremiumSelect
        id={`${id}-month`}
        aria-label={settings.month}
        aria-invalid={ariaInvalid}
        className={selectClass}
        value={parts.month}
        onChange={(e) => apply({ month: e.target.value })}
      >
        <option value="">—</option>
        {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
          <option key={m} value={String(m).padStart(2, "0")}>
            {monthName(m)}
          </option>
        ))}
      </PremiumSelect>
      <PremiumSelect
        id={`${id}-year`}
        aria-label={settings.year}
        aria-invalid={ariaInvalid}
        className={selectClass}
        value={parts.year}
        onChange={(e) => apply({ year: e.target.value })}
      >
        <option value="">—</option>
        {years.map((y) => (
          <option key={y} value={String(y)}>
            {y}
          </option>
        ))}
      </PremiumSelect>
    </div>
  );
}
