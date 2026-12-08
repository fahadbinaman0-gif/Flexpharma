import { cn } from "@/lib/utils";

/**
 * English + Bangla mark (user, 2026-12-08): the lucide Languages
 * icon shows 文 (Chinese) over an A, which reads as Hindi/Chinese —
 * this app is English and Bangla only. The mark keeps the old
 * icon's style — one letter stacked over the other — but with E
 * for English and B for Bangla (user correction, 2026-12-08: not
 * the A-plus-Bangla-letter version). Used in the Preferences card and the top-bar language
 * toggle, wherever the old icon was.
 */
export function LanguageMark({
  className,
  "aria-hidden": ariaHidden = true,
}: {
  className?: string;
  "aria-hidden"?: boolean | "true" | "false";
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden={ariaHidden}
      className={cn("shrink-0", className)}
    >
      <text x="2" y="11" fontSize="12" fontWeight="700">E</text>
      <text x="12" y="22" fontSize="12" fontWeight="700">B</text>
    </svg>
  );
}
