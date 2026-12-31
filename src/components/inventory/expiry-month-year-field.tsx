"use client";

import { useState } from "react";
import { useLanguage } from "@/lib/i18n/language-context";
import { todayDhakaISO } from "@/lib/dates";
import {
  expiryPick,
  type ExpiryParts,
} from "@/lib/validation/inventory";
import { PremiumSelect } from "@/components/ui/premium-select";

/**
 * Expiry date picker for medicine batches — replaces the native
 * <input type="date">. Medicine boxes print expiry as month + year
 * (e.g. 12/2028), no day, and the native picker made that painful:
 * US mm/dd/yyyy order (a swap risk in this Bangladeshi app), ~24 taps
 * to reach a date 2 years out, a popup that covers the submit button,
 * and typed digits that garble (all verified live 2026-12-03).
 *
 * Two dropdowns instead: month (by name, never a number) and year.
 * The value stays the YYYY-MM-DD string the validation and the server
 * actions already expect — the last day of the chosen month, so a
 * batch expiring "Dec 2028" stays sellable through 31 Dec 2028. Either
 * dropdown blank means no date (""). No schema or server change was
 * needed: the component only changes how the same string is picked.
 *
 * The picked parts live in local state (initialised from the form
 * value once) and only the completed value is reported up: a
 * half-picked expiry must stay visible in the dropdowns, and deriving
 * them from the value alone snaps a first pick back to "—".
 */
export function ExpiryMonthYearField({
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
  const inv = t.inventory;

  const [parts, setParts] = useState<ExpiryParts>(() => {
    const match = /^(\d{4})-(\d{2})-\d{2}$/.exec(value);
    return { month: match?.[2] ?? "", year: match?.[1] ?? "" };
  });

  const thisYear = Number(todayDhakaISO().slice(0, 4));
  const years = Array.from({ length: 11 }, (_, i) => thisYear + i);

  const monthTag = locale === "bn" ? "bn-BD" : "en-GB";
  const monthName = (m: number) =>
    new Intl.DateTimeFormat(monthTag, { month: "short" }).format(
      new Date(2026, m - 1, 1),
    );

  const apply = (change: Partial<ExpiryParts>) => {
    const next = expiryPick(parts, change);
    setParts(next.parts);
    onChange(next.value);
  };

  const selectClass =
    "flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm";

  return (
    <div className="flex gap-2">
      <PremiumSelect
        id={id}
        aria-label={inv.expiryMonth}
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
        aria-label={inv.expiryYear}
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
