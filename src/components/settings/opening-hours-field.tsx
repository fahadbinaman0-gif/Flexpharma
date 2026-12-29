"use client";

import { useEffect, useState } from "react";
import { Check, ChevronDown, Clock3, Eraser, MoonStar, Sunrise } from "lucide-react";
import { useLanguage } from "@/lib/i18n/language-context";
import {
  openingHoursPick,
  parseOpeningHours,
  type OpeningHoursParts,
} from "@/lib/dates";

const BLANK: OpeningHoursParts = {
  openHour: "",
  openMinute: "",
  openPeriod: "",
  closeHour: "",
  closeMinute: "",
  closePeriod: "",
};
const DEFAULTS: OpeningHoursParts = {
  openHour: "9",
  openMinute: "00",
  openPeriod: "AM",
  closeHour: "10",
  closeMinute: "00",
  closePeriod: "PM",
};

/**
 * Opening-hours picker — professional digital time sheet (owner,
 * 2026-12-28): one premium field showing "9:00 AM - 10:00 PM",
 * tapping it opens a sheet with Opens / Closes tabs, an hour grid,
 * minute chips and an AM/PM switch. Replaces the six plain
 * dropdowns. The value stays the "9:00 AM - 10:00 PM" string the
 * validation and the server action already expect; "" means no
 * hours set. Minutes are offered in 15-minute steps.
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
  const { locale, t } = useLanguage();
  const settings = t.pages.settings;
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"open" | "close">("open");
  const [draft, setDraft] = useState<OpeningHoursParts>(BLANK);
  const [draftValue, setDraftValue] = useState("");
  const [picked, setPicked] = useState<string | null>(null);
  const shown = picked ?? value;
  const setShown = setPicked;

  const digits = (text: string) =>
    locale === "bn"
      ? text.replace(/\d/g, (d) => "০১২৩৪৫৬৭৮৯"[Number(d)])
      : text;
  const timeLabel = (hour: string, minute: string, period: string) =>
    hour && minute && period ? digits(`${hour}:${minute} ${period}`) : "—";
  const openLabel = timeLabel(draft.openHour, draft.openMinute, draft.openPeriod);
  const closeLabel = timeLabel(
    draft.closeHour,
    draft.closeMinute,
    draft.closePeriod,
  );
  const isBlank = Object.values(draft).every((part) => !part);
  const canDone = isBlank || Boolean(draftValue);

  const openPicker = () => {
    const parsed = parseOpeningHours(shown);
    const initial = parsed.openHour ? parsed : DEFAULTS;
    setDraft(initial);
    setDraftValue(openingHoursPick(initial, {}).value);
    setTab("open");
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  const apply = (change: Partial<OpeningHoursParts>) => {
    const next = openingHoursPick(draft, change);
    setDraft(next.parts);
    setDraftValue(next.value);
  };

  const keys: {
    hour: "openHour" | "closeHour";
    minute: "openMinute" | "closeMinute";
    period: "openPeriod" | "closePeriod";
  } =
    tab === "open"
      ? { hour: "openHour", minute: "openMinute", period: "openPeriod" }
      : { hour: "closeHour", minute: "closeMinute", period: "closePeriod" };
  const hours = Array.from({ length: 12 }, (_, i) => String(i + 1));
  const minutes = ["00", "15", "30", "45"];

  const choiceClass = (selected: boolean) =>
    `flex min-w-0 items-center justify-center rounded-xl text-sm transition ${
      selected
        ? "bg-gradient-to-br from-[#0d4a63] to-teal-500 font-bold text-white shadow-[0_10px_20px_-8px_rgb(13_148_136/0.85),inset_0_1px_0_rgb(255_255_255/0.35)]"
        : "bg-white font-semibold text-slate-700 ring-1 ring-inset ring-slate-200 hover:bg-teal-50 hover:text-teal-800 dark:bg-white/5 dark:text-slate-200 dark:ring-white/10 dark:hover:bg-white/10"
    }`;

  return (
    <>
      <button
        id={id}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        data-invalid={ariaInvalid || undefined}
        aria-label={`${settings.openingHours}: ${shown ? digits(shown) : settings.chooseOpeningHours}`}
        onClick={openPicker}
        className={`group flex h-12 w-full min-w-0 items-center gap-3 rounded-2xl border bg-white px-2.5 text-left shadow-[0_10px_24px_-16px_rgb(10_43_67/0.45),inset_0_1px_0_rgb(255_255_255/0.9)] outline-none transition hover:border-teal-300 hover:shadow-md focus-visible:border-teal-500 focus-visible:ring-4 focus-visible:ring-teal-500/15 dark:bg-white/5 dark:hover:border-teal-500/50 ${
          ariaInvalid
            ? "border-red-400 dark:border-red-500/60"
            : "border-slate-200 dark:border-white/10"
        }`}
      >
        <span
          aria-hidden="true"
          className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-amber-500 to-orange-500 text-white shadow-[0_8px_16px_-8px_rgb(245_158_11/0.9),inset_0_1px_0_rgb(255_255_255/0.35)]"
        >
          <Clock3 className="size-[18px]" />
        </span>
        <span
          className={`min-w-0 flex-1 truncate text-sm ${
            shown
              ? "font-bold tracking-tight text-slate-800 dark:text-white"
              : "text-slate-400 dark:text-slate-500"
          }`}
        >
          {shown ? digits(shown) : settings.chooseOpeningHours}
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
          aria-label={settings.chooseOpeningHours}
        >
          <button
            type="button"
            tabIndex={-1}
            aria-hidden="true"
            onClick={() => setOpen(false)}
            className="absolute inset-0 cursor-default bg-slate-950/55 backdrop-blur-[3px]"
          />
          <div className="relative max-h-[92dvh] w-full min-w-0 max-w-[24rem] overflow-y-auto rounded-t-[1.75rem] border border-white/60 bg-gradient-to-b from-white to-slate-50 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-[0_28px_70px_-18px_rgb(10_43_67/0.55)] dark:border-white/10 dark:from-slate-900 dark:to-slate-950 sm:rounded-[1.75rem] sm:p-5">
            <span
              aria-hidden="true"
              className="mx-auto mb-3 block h-1.5 w-12 rounded-full bg-slate-200 dark:bg-white/15 sm:hidden"
            />

            {/* Chosen-hours hero */}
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
                {settings.openingHours}
              </p>
              <p className="relative mt-1 flex min-w-0 items-center gap-2 text-lg font-bold tracking-tight">
                <span className="truncate">{openLabel}</span>
                <span aria-hidden="true" className="shrink-0 text-teal-200">
                  –
                </span>
                <span className="truncate">{closeLabel}</span>
              </p>
            </div>

            {/* Opens / Closes tabs */}
            <div
              className="mt-4 grid grid-cols-2 gap-1 rounded-2xl bg-slate-100 p-1 dark:bg-white/10"
              role="tablist"
              aria-label={settings.openingHours}
            >
              {(
                [
                  { key: "open", label: settings.opens, Icon: Sunrise },
                  { key: "close", label: settings.closes, Icon: MoonStar },
                ] as const
              ).map(({ key, label, Icon }) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={tab === key}
                  onClick={() => setTab(key)}
                  className={`flex h-11 min-w-0 items-center justify-center gap-1.5 rounded-xl text-sm font-bold transition ${
                    tab === key
                      ? "bg-white text-[#0a2b43] shadow-[0_8px_18px_-10px_rgb(10_43_67/0.55)] dark:bg-slate-800 dark:text-white"
                      : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white"
                  }`}
                >
                  <Icon className="size-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{label}</span>
                </button>
              ))}
            </div>

            <p className="mt-4 text-xs font-bold uppercase tracking-[0.12em] text-slate-400 dark:text-slate-500">
              {settings.hour}
            </p>
            <div className="mt-2 grid grid-cols-6 gap-1.5">
              {hours.map((hour) => (
                <button
                  key={hour}
                  type="button"
                  aria-pressed={draft[keys.hour] === hour}
                  aria-label={`${settings.hour} ${digits(hour)}`}
                  onClick={() => apply({ [keys.hour]: hour })}
                  className={`${choiceClass(draft[keys.hour] === hour)} h-11`}
                >
                  {digits(hour)}
                </button>
              ))}
            </div>

            <div className="mt-4 grid min-w-0 grid-cols-[1fr_auto] items-end gap-3">
              <div className="min-w-0">
                <p className="text-xs font-bold uppercase tracking-[0.12em] text-slate-400 dark:text-slate-500">
                  {settings.minute}
                </p>
                <div className="mt-2 grid grid-cols-4 gap-1.5">
                  {minutes.map((minute) => (
                    <button
                      key={minute}
                      type="button"
                      aria-pressed={draft[keys.minute] === minute}
                      aria-label={`${settings.minute} ${digits(minute)}`}
                      onClick={() => apply({ [keys.minute]: minute })}
                      className={`${choiceClass(draft[keys.minute] === minute)} h-11 px-1`}
                    >
                      {digits(minute)}
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid shrink-0 grid-cols-2 gap-1 rounded-2xl bg-slate-100 p-1 dark:bg-white/10">
                {(["AM", "PM"] as const).map((period) => (
                  <button
                    key={period}
                    type="button"
                    aria-pressed={draft[keys.period] === period}
                    onClick={() => apply({ [keys.period]: period })}
                    className={`flex h-11 items-center justify-center rounded-xl px-3.5 text-sm font-bold transition ${
                      draft[keys.period] === period
                        ? "bg-gradient-to-br from-[#0d4a63] to-teal-500 text-white shadow-[0_10px_20px_-8px_rgb(13_148_136/0.85)]"
                        : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white"
                    }`}
                  >
                    {period}
                  </button>
                ))}
              </div>
            </div>

            {/* Actions */}
            <div className="mt-5 flex min-w-0 items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setDraft(BLANK);
                  setDraftValue("");
                }}
                disabled={isBlank}
                className="flex h-11 shrink-0 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-slate-500 transition enabled:hover:bg-red-50 enabled:hover:text-red-600 disabled:opacity-35 dark:text-slate-400 dark:enabled:hover:bg-red-500/10"
              >
                <Eraser className="size-4" aria-hidden="true" />
                {settings.clearDate}
              </button>
              <span className="min-w-0 flex-1" />
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="h-11 shrink-0 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:hover:bg-white/10"
              >
                {t.common.cancel}
              </button>
              <button
                type="button"
                autoFocus
                disabled={!canDone}
                onClick={() => {
                  const next = isBlank ? "" : draftValue;
                  setShown(next);
                  onChange(next);
                  setOpen(false);
                }}
                className="flex h-11 shrink-0 items-center gap-1.5 rounded-xl bg-gradient-to-br from-[#0d4a63] to-teal-500 px-5 text-sm font-bold text-white shadow-[0_12px_24px_-10px_rgb(13_148_136/0.8)] transition enabled:hover:from-[#0a3a4f] enabled:hover:to-teal-600 disabled:opacity-40"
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
