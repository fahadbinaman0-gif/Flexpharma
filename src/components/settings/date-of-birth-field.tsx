"use client";

import { useEffect, useMemo, useState } from "react";
import {
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Eraser,
} from "lucide-react";
import { useLanguage } from "@/lib/i18n/language-context";
import { daysInMonth, parseDateParts, todayDhakaISO } from "@/lib/dates";
import { PremiumSelect } from "@/components/ui/premium-select";

/**
 * Date of birth picker — professional digital calendar (owner,
 * 2026-12-28): one premium field showing the chosen date, tapping it
 * opens a calendar sheet with month/year jump controls and a day
 * grid. Replaces the three plain Day/Month/Year dropdowns. The value
 * stays the YYYY-MM-DD string validation and the server action
 * already expect; "" means no date. Future dates and dates over 100
 * years back cannot be picked. All labels, month/weekday names and
 * numerals follow the app language (English / Bangla).
 */
export function DateOfBirthField({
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
  const tag = locale === "bn" ? "bn-BD" : "en-GB";

  const today = todayDhakaISO();
  const todayParts = parseDateParts(today);
  const maxYear = Number(todayParts.year);
  const minYear = maxYear - 100;

  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(value);
  // The box shows this immediately on pick (owner bug, 2026-12-28:
  // after selecting, the box still showed the old date). It mirrors
  // the form value, but updates the moment a day is tapped, so the
  // field can never lag behind the selection.
  const [picked, setPicked] = useState<string | null>(null);
  const shown = picked ?? value;
  const setShown = setPicked;
  const [original, setOriginal] = useState(value);
  const [viewYear, setViewYear] = useState(maxYear);
  const [viewMonth, setViewMonth] = useState(Number(todayParts.month));

  const number = useMemo(
    () => new Intl.NumberFormat(tag, { useGrouping: false }),
    [tag],
  );
  const monthName = (month: number, style: "long" | "short" = "long") =>
    new Intl.DateTimeFormat(tag, { month: style, timeZone: "UTC" }).format(
      new Date(Date.UTC(2026, month - 1, 1)),
    );
  const formatLong = (iso: string) => {
    const parts = parseDateParts(iso);
    if (!parts.year) return "";
    return new Intl.DateTimeFormat(tag, {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    }).format(
      new Date(
        Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day)),
      ),
    );
  };
  const formatShort = (iso: string) => {
    const parts = parseDateParts(iso);
    if (!parts.year) return "";
    return new Intl.DateTimeFormat(tag, {
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    }).format(
      new Date(
        Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day)),
      ),
    );
  };

  const openPicker = () => {
    const base = parseDateParts(shown || today);
    setOriginal(shown);
    setDraft(shown);
    setViewYear(Math.min(maxYear, Math.max(minYear, Number(base.year))));
    setViewMonth(Number(base.month));
    setOpen(true);
  };

  const cancelPicker = () => {
    setDraft(original);
    setShown(original);
    onChange(original);
    setOpen(false);
  };
  const pickDay = (iso: string) => {
    setDraft(iso);
    setShown(iso);
    onChange(iso);
  };

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") cancelPicker();
    };
    document.addEventListener("keydown", onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, original]);

  const years = Array.from(
    { length: maxYear - minYear + 1 },
    (_, i) => maxYear - i,
  );
  const firstWeekday = new Date(Date.UTC(viewYear, viewMonth - 1, 1)).getUTCDay();
  const monthDays = daysInMonth(viewYear, viewMonth);
  const cells: Array<number | null> = [
    ...Array.from({ length: firstWeekday }, () => null),
    ...Array.from({ length: monthDays }, (_, i) => i + 1),
  ];
  while (cells.length % 7 !== 0) cells.push(null);

  const weekdays = Array.from({ length: 7 }, (_, i) =>
    new Intl.DateTimeFormat(tag, { weekday: "narrow", timeZone: "UTC" }).format(
      new Date(Date.UTC(2026, 10, 1 + i)), // 1 Nov 2026 is a Sunday
    ),
  );

  const isoFor = (day: number) =>
    `${viewYear}-${String(viewMonth).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  const canGoPrevious = viewYear > minYear || viewMonth > 1;
  const canGoNext =
    viewYear < maxYear ||
    (viewYear === maxYear && viewMonth < Number(todayParts.month));
  const moveMonth = (step: number) => {
    const next = new Date(Date.UTC(viewYear, viewMonth - 1 + step, 1));
    setViewYear(next.getUTCFullYear());
    setViewMonth(next.getUTCMonth() + 1);
  };

  const selectClass =
    "h-11 min-w-0 flex-1 appearance-none rounded-xl border border-slate-200 bg-white px-3 pr-8 text-sm font-semibold text-slate-800 shadow-sm outline-none transition focus:border-teal-500 focus:ring-4 focus:ring-teal-500/15 dark:border-white/10 dark:bg-white/5 dark:text-white";

  return (
    <>
      <button
        id={id}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        data-invalid={ariaInvalid || undefined}
        aria-label={`${settings.dateOfBirth}: ${shown ? formatLong(shown) : settings.chooseDateOfBirth}`}
        onClick={openPicker}
        className={`group flex h-11 w-full min-w-0 items-center gap-3 rounded-xl border bg-white px-2.5 text-left shadow-sm outline-none transition hover:border-teal-300 hover:shadow-md focus-visible:border-teal-500 focus-visible:ring-4 focus-visible:ring-teal-500/15 dark:bg-white/5 dark:hover:border-teal-500/50 ${
          ariaInvalid
            ? "border-red-400 dark:border-red-500/60"
            : "border-input dark:border-white/10"
        }`}
      >
        <span
          aria-hidden="true"
          className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-[#0d4a63] to-teal-500 text-white shadow-[0_8px_16px_-8px_rgb(13_148_136/0.8),inset_0_1px_0_rgb(255_255_255/0.35)]"
        >
          <CalendarDays className="size-4" />
        </span>
        <span
          className={`min-w-0 flex-1 truncate text-sm ${
            shown
              ? "font-semibold text-slate-800 dark:text-white"
              : "text-slate-400 dark:text-slate-500"
          }`}
        >
          {shown ? formatShort(shown) : settings.chooseDateOfBirth}
        </span>
        <ChevronDown
          aria-hidden="true"
          className="size-4 shrink-0 text-slate-400 transition group-hover:text-teal-600"
        />
      </button>

      {open ? (
        <div
          className="fixed inset-0 z-[70] flex items-end justify-center sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={settings.chooseDateOfBirth}
        >
          <button
            type="button"
            tabIndex={-1}
            aria-hidden="true"
            onClick={cancelPicker}
            className="absolute inset-0 cursor-default bg-slate-950/55 backdrop-blur-[3px]"
          />
          <div className="relative max-h-[92dvh] w-full min-w-0 max-w-[24rem] overflow-y-auto rounded-t-[1.75rem] border border-white/60 bg-gradient-to-b from-white to-slate-50 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-[0_28px_70px_-18px_rgb(10_43_67/0.55)] dark:border-white/10 dark:from-slate-900 dark:to-slate-950 sm:rounded-[1.75rem] sm:p-5">
            <span
              aria-hidden="true"
              className="mx-auto mb-3 block h-1.5 w-12 rounded-full bg-slate-200 dark:bg-white/15 sm:hidden"
            />

            {/* Selected-date hero */}
            <div className="relative min-w-0 overflow-hidden rounded-2xl bg-gradient-to-br from-[#0a2b43] via-[#0d3d56] to-teal-600 px-4 py-3.5 text-white shadow-[0_16px_34px_-16px_rgb(10_43_67/0.7)]">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -right-8 -top-10 size-32 rounded-full bg-white/10 blur-2xl"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 h-px bg-white/40"
              />
              <p className="relative text-[0.68rem] font-bold uppercase tracking-[0.14em] text-teal-100/80">
                {settings.dateOfBirth}
              </p>
              <p className="relative mt-1 truncate text-lg font-bold tracking-tight">
                {draft ? formatLong(draft) : settings.chooseDateOfBirth}
              </p>
            </div>

            {/* Month / year jump + steppers */}
            <div className="mt-4 flex min-w-0 items-center gap-2">
              <button
                type="button"
                aria-label={settings.previousMonth}
                disabled={!canGoPrevious}
                onClick={() => moveMonth(-1)}
                className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 shadow-sm transition enabled:hover:border-teal-300 enabled:hover:text-teal-700 disabled:opacity-35 dark:border-white/10 dark:bg-white/5 dark:text-slate-300"
              >
                <ChevronLeft className="size-5" aria-hidden="true" />
              </button>
              <div className="relative min-w-0 flex-[1.35]">
                <PremiumSelect
                  aria-label={settings.month}
                  className={`${selectClass} w-full`}
                  value={viewMonth}
                  onChange={(e) => setViewMonth(Number(e.target.value))}
                >
                  {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                    <option
                      key={m}
                      value={m}
                      disabled={
                        viewYear === maxYear && m > Number(todayParts.month)
                      }
                    >
                      {monthName(m)}
                    </option>
                  ))}
                </PremiumSelect>
                <ChevronDown
                  aria-hidden="true"
                  className="pointer-events-none absolute right-2.5 top-1/2 size-4 -translate-y-1/2 text-slate-400"
                />
              </div>
              <div className="relative min-w-0 flex-1">
                <PremiumSelect
                  aria-label={settings.year}
                  className={`${selectClass} w-full`}
                  value={viewYear}
                  onChange={(e) => {
                    const year = Number(e.target.value);
                    setViewYear(year);
                    if (year === maxYear && viewMonth > Number(todayParts.month)) {
                      setViewMonth(Number(todayParts.month));
                    }
                  }}
                >
                  {years.map((y) => (
                    <option key={y} value={y}>
                      {number.format(y)}
                    </option>
                  ))}
                </PremiumSelect>
                <ChevronDown
                  aria-hidden="true"
                  className="pointer-events-none absolute right-2.5 top-1/2 size-4 -translate-y-1/2 text-slate-400"
                />
              </div>
              <button
                type="button"
                aria-label={settings.nextMonth}
                disabled={!canGoNext}
                onClick={() => moveMonth(1)}
                className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 shadow-sm transition enabled:hover:border-teal-300 enabled:hover:text-teal-700 disabled:opacity-35 dark:border-white/10 dark:bg-white/5 dark:text-slate-300"
              >
                <ChevronRight className="size-5" aria-hidden="true" />
              </button>
            </div>

            {/* Weekday header + day grid */}
            <div className="mt-3 grid grid-cols-7 gap-1" aria-hidden="true">
              {weekdays.map((day, i) => (
                <span
                  key={i}
                  className="flex h-8 items-center justify-center text-[0.7rem] font-bold uppercase tracking-wide text-slate-400 dark:text-slate-500"
                >
                  {day}
                </span>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1">
              {cells.map((day, i) => {
                if (day === null) return <span key={i} aria-hidden="true" />;
                const iso = isoFor(day);
                const selected = draft === iso;
                const isToday = iso === today;
                const future = iso > today;
                return (
                  <button
                    key={i}
                    type="button"
                    disabled={future}
                    aria-pressed={selected}
                    aria-label={formatLong(iso)}
                    onClick={() => pickDay(iso)}
                    className={`flex aspect-square min-w-0 items-center justify-center rounded-xl text-sm transition ${
                      selected
                        ? "bg-gradient-to-br from-[#0d4a63] to-teal-500 font-bold text-white shadow-[0_10px_20px_-8px_rgb(13_148_136/0.85),inset_0_1px_0_rgb(255_255_255/0.35)]"
                        : future
                          ? "cursor-not-allowed text-slate-300 dark:text-slate-700"
                          : isToday
                            ? "font-bold text-teal-700 ring-1 ring-inset ring-teal-400 hover:bg-teal-50 dark:text-teal-300 dark:hover:bg-teal-500/10"
                            : "font-medium text-slate-700 hover:bg-teal-50 hover:text-teal-800 dark:text-slate-200 dark:hover:bg-white/10"
                    }`}
                  >
                    {number.format(day)}
                  </button>
                );
              })}
            </div>

            {/* Actions */}
            <div className="mt-4 flex min-w-0 items-center gap-2">
              <button
                type="button"
                onClick={() => pickDay("")}
                disabled={!draft}
                className="flex h-11 shrink-0 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-slate-500 transition enabled:hover:bg-red-50 enabled:hover:text-red-600 disabled:opacity-35 dark:text-slate-400 dark:enabled:hover:bg-red-500/10"
              >
                <Eraser className="size-4" aria-hidden="true" />
                {settings.clearDate}
              </button>
              <span className="min-w-0 flex-1" />
              <button
                type="button"
                onClick={cancelPicker}
                className="h-11 shrink-0 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:hover:bg-white/10"
              >
                {t.common.cancel}
              </button>
              <button
                type="button"
                autoFocus
                onClick={() => {
                  setShown(draft);
                  onChange(draft);
                  setOpen(false);
                }}
                className="flex h-11 shrink-0 items-center gap-1.5 rounded-xl bg-gradient-to-br from-[#0d4a63] to-teal-500 px-5 text-sm font-bold text-white shadow-[0_12px_24px_-10px_rgb(13_148_136/0.8)] transition hover:from-[#0a3a4f] hover:to-teal-600"
              >
                <Check className="size-4" aria-hidden="true" />
                {t.common.done}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
