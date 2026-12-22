"use client";

import { useState } from "react";
import { useLanguage } from "@/lib/i18n/language-context";
import {
  openingHoursPick,
  parseOpeningHours,
  type OpeningHoursParts,
} from "@/lib/dates";

/**
 * Opening-hours picker — two 12-hour times (Opens / Closes), each
 * Hour + Minute + AM/PM dropdowns. The native <input type="time">
 * shows a 24-hour clock with no AM/PM on most browsers, so the
 * field is dropdowns instead, like the Day / Month / Year pickers.
 * The value stays the "9:00 AM - 10:00 PM" string the validation
 * and the server action already expect; minutes are offered in
 * 15-minute steps. Any time blank means no hours ("").
 *
 * The picked parts live in local state (initialised from the form
 * value once) and only the completed value is reported up: a
 * half-picked time must stay visible in the dropdowns, and deriving
 * them from the value alone snaps a first pick back to "—".
 */
export function OpeningHoursField({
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
  const { t } = useLanguage();
  const settings = t.pages.settings;

  const [parts, setParts] = useState<OpeningHoursParts>(() =>
    parseOpeningHours(value),
  );

  const apply = (change: Partial<OpeningHoursParts>) => {
    const next = openingHoursPick(parts, change);
    setParts(next.parts);
    onChange(next.value);
  };

  const selectClass =
    "flex h-10 w-full min-w-0 flex-1 rounded-md border border-input bg-background px-2 py-2 text-sm";
  const hours = Array.from({ length: 12 }, (_, i) => i + 1);
  const minutes = ["00", "15", "30", "45"];

  const timeRow = (
    label: string,
    hourKey: "openHour" | "closeHour",
    minuteKey: "openMinute" | "closeMinute",
    periodKey: "openPeriod" | "closePeriod",
  ) => (
    <div className="flex items-center gap-2">
      <span className="w-12 shrink-0 break-words text-sm text-muted-foreground">
        {label}
      </span>
      <select
        id={`${id}-${hourKey}`}
        aria-label={`${label} ${settings.hour}`}
        aria-invalid={ariaInvalid}
        className={selectClass}
        value={parts[hourKey]}
        onChange={(e) => apply({ [hourKey]: e.target.value })}
      >
        <option value="">—</option>
        {hours.map((h) => (
          <option key={h} value={String(h)}>
            {h}
          </option>
        ))}
      </select>
      <select
        id={`${id}-${minuteKey}`}
        aria-label={`${label} ${settings.minute}`}
        aria-invalid={ariaInvalid}
        className={selectClass}
        value={parts[minuteKey]}
        onChange={(e) => apply({ [minuteKey]: e.target.value })}
      >
        <option value="">—</option>
        {minutes.map((m) => (
          <option key={m} value={m}>
            {m}
          </option>
        ))}
      </select>
      <select
        id={`${id}-${periodKey}`}
        aria-label={label}
        aria-invalid={ariaInvalid}
        className={selectClass}
        value={parts[periodKey]}
        onChange={(e) => apply({ [periodKey]: e.target.value })}
      >
        <option value="">—</option>
        <option value="AM">AM</option>
        <option value="PM">PM</option>
      </select>
    </div>
  );

  return (
    <div className="flex flex-col gap-2">
      {timeRow(settings.opens, "openHour", "openMinute", "openPeriod")}
      {timeRow(settings.closes, "closeHour", "closeMinute", "closePeriod")}
    </div>
  );
}
