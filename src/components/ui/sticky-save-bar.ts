/**
 * Elegant sticky save/action bar (v3, owner 2026-12-31; glassy
 * gradient rejected 2026-12-29) — clean white surface, hairline
 * border, soft layered shadow, generous rounding. Dark theme:
 * deep navy surface, white text stays readable.
 */
export const stickySaveBarClass =
  "sticky bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-20 rounded-[22px] border border-slate-200 bg-white p-2.5 shadow-[0_1px_2px_rgb(15_23_42/0.05),0_16px_40px_-16px_rgb(15_23_42/0.35)] ring-1 ring-slate-900/[0.04] dark:border-white/10 dark:bg-slate-900 dark:shadow-[0_16px_40px_-16px_rgb(0_0_0/0.8)] dark:ring-white/[0.06]";

/**
 * The matching primary button inside the save bar: dark navy pill
 * (white pill in dark theme), big tap target, gentle press feel.
 */
export const saveBarButtonClass =
  "h-12 shrink-0 touch-manipulation select-none rounded-full bg-slate-900 px-8 text-[15px] font-semibold text-white shadow-[0_10px_24px_-10px_rgb(15_23_42/0.7)] transition-transform duration-150 [-webkit-tap-highlight-color:transparent] hover:bg-slate-800 active:scale-[0.97] dark:bg-white dark:text-slate-900 dark:shadow-[0_10px_24px_-10px_rgb(0_0_0/0.9)] dark:hover:bg-slate-100";
