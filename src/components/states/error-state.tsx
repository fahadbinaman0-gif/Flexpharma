import type { ReactNode } from "react";
import { CircleAlert } from "lucide-react";

/** Error state: plain-language message, never internal error details. */
export function ErrorState({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center rounded-2xl border border-red-200 bg-red-50 px-6 py-12 text-center shadow-[0_8px_30px_-12px_rgb(127_29_29/0.25)] dark:bg-red-950/40"
    >
      <span className="flex size-12 items-center justify-center rounded-full bg-red-100 dark:bg-red-900/40">
        <CircleAlert className="size-6 text-destructive" aria-hidden="true" />
      </span>
      <h2 className="mt-4 text-base font-semibold">{title}</h2>
      {description ? (
        <p className="mt-1 max-w-md text-sm leading-relaxed text-muted-foreground">
          {description}
        </p>
      ) : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}
