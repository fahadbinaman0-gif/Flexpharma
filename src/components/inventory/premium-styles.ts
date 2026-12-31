/**
 * Shared premium look for the Medicines + Inventory sections
 * (owner, 2026-12-30: tidy, premium, professional, light + dark).
 * Same navy-teal language as the Dues / customer premium work:
 * soft white-to-mist cards in light mode, deep slate-to-navy in
 * dark mode — every light surface carries its dark: stops, so no
 * card stays white and no text goes invisible in dark mode.
 */
export const PREMIUM_CARD =
  "relative overflow-hidden rounded-[1.25rem] border border-slate-200/70 bg-gradient-to-br from-white via-white to-[#f4f8fb] text-slate-900 shadow-[0_10px_28px_-14px_rgb(10_43_67/0.28),0_2px_6px_-2px_rgb(10_43_67/0.10),inset_0_1px_0_#ffffff] dark:border-white/10 dark:from-slate-900 dark:via-slate-900 dark:to-brand-950/60 dark:text-white dark:shadow-[0_10px_28px_-14px_rgb(0_0_0/0.70)]";

export const PREMIUM_HERO =
  "relative overflow-hidden rounded-[1.4rem] bg-[linear-gradient(120deg,#06283d_0%,#0b5578_48%,#0d7a6e_105%)] text-white shadow-[0_22px_44px_-18px_rgb(6_40_61/0.70),inset_0_1px_0_rgb(255_255_255/0.18)]";

export const PREMIUM_SEARCH =
  "h-12 min-w-0 rounded-2xl border-slate-200/80 bg-white pl-11 pr-10 text-sm shadow-[0_8px_22px_-14px_rgb(10_43_67/0.35)] focus-visible:ring-brand-500 dark:border-white/10 dark:bg-slate-900 dark:text-white";

export const PREMIUM_INPUT =
  "h-11 min-w-0 rounded-xl border-slate-200 bg-white px-3.5 text-[15px] shadow-[0_8px_20px_-16px_rgb(10_43_67/0.45)] transition hover:border-teal-300 focus-visible:border-teal-500 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-teal-500/15 dark:border-white/10 dark:bg-white/5 dark:text-white dark:shadow-none dark:hover:border-teal-500/50";

export const PREMIUM_LABEL =
  "text-sm font-semibold text-slate-700 dark:text-slate-200";

export const PREMIUM_ICON_TILE =
  "flex shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#0d9488] to-[#0b5578] text-white shadow-[0_8px_16px_-8px_rgb(10_43_67/0.7),inset_0_1px_0_rgb(255_255_255/0.35)]";

export const PREMIUM_PRICE_PILL =
  "max-w-full truncate whitespace-nowrap rounded-full bg-gradient-to-b from-teal-50 to-brand-50 px-2 py-0.5 text-[11px] font-bold tabular-nums text-brand-800 ring-1 ring-inset ring-brand-100 dark:from-teal-400/25 dark:to-teal-500/10 dark:text-teal-100 dark:ring-teal-400/25";

export const PREMIUM_SUBMIT =
  "h-11 w-full touch-manipulation rounded-xl px-6 text-[15px] font-bold sm:w-auto";
