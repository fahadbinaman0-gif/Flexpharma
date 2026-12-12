import Link from "next/link";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type {
  OnboardingChecklistStep,
  OnboardingStepId,
} from "@/lib/onboarding";
import { cn } from "@/lib/utils";

export interface OnboardingChecklistLabels {
  title: string;
  description: string;
  /** "{done} of {total} done" */
  stepsDone: string;
  /** "{n} min" */
  minutes: string;
  open: string;
  done: string;
  stepTitles: Record<OnboardingStepId, string>;
  stepHints: Record<OnboardingStepId, string>;
  /** Link to the welcome setup / shelf categories (/setup). */
  setupLink: string;
}

/**
 * "Get your pharmacy selling" — the new-pharmacy checklist on the
 * dashboard. Server component, no client JavaScript: every step is a
 * plain link to the page where the action lives. It renders only
 * while at least one step is undone (the page gates on
 * checklist.show), so an established pharmacy never sees it — there
 * is no dismiss button to manage and nothing to nag with.
 */
export function OnboardingChecklist({
  steps,
  doneCount,
  totalCount,
  labels,
}: {
  steps: OnboardingChecklistStep[];
  doneCount: number;
  totalCount: number;
  labels: OnboardingChecklistLabels;
}) {
  const donePct =
    totalCount === 0 ? 0 : Math.round((doneCount / totalCount) * 100);
  return (
    <Card>
      <CardHeader>
        <div className="flex items-start justify-between gap-4">
          <div>
            <CardTitle>{labels.title}</CardTitle>
            <CardDescription>{labels.description}</CardDescription>
          </div>
          <span className="shrink-0 rounded-full bg-brand-50 px-2.5 py-1 text-xs font-medium text-brand-700 dark:bg-brand-950/60 dark:text-brand-300">
            {labels.stepsDone
              .replace("{done}", String(doneCount))
              .replace("{total}", String(totalCount))}
          </span>
        </div>
        <div
          className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted"
          role="progressbar"
          aria-valuenow={doneCount}
          aria-valuemin={0}
          aria-valuemax={totalCount}
          aria-label={labels.title}
        >
          <span
            className="block h-full rounded-full bg-brand-500"
            style={{ width: `${donePct}%` }}
          />
        </div>
      </CardHeader>
      <CardContent>
        <ul className="divide-y">
          {steps.map((step, index) => (
            <li
              key={step.id}
              className="flex items-center gap-3 py-3 first:pt-0 last:pb-0"
            >
              {step.done ? (
                <CheckCircle2
                  className="size-5 shrink-0 text-green-600 dark:text-green-400"
                  aria-hidden="true"
                />
              ) : (
                <span
                  className="flex size-5 shrink-0 items-center justify-center rounded-full border border-muted-foreground/40 text-xs font-medium text-muted-foreground"
                  aria-hidden="true"
                >
                  {index + 1}
                </span>
              )}
              <span className="min-w-0 flex-1">
                <span
                  className={cn(
                    "block truncate text-sm font-medium",
                    step.done && "text-muted-foreground",
                  )}
                >
                  {labels.stepTitles[step.id]}
                </span>
                <span className="block text-xs text-muted-foreground">
                  {labels.stepHints[step.id]} ·{" "}
                  {labels.minutes.replace("{n}", String(step.minutes))}
                </span>
              </span>
              {step.done ? (
                <span className="shrink-0 rounded-full bg-green-50 px-2 py-0.5 text-xs font-medium text-green-700 dark:bg-green-950/60 dark:text-green-400">
                  {labels.done}
                </span>
              ) : (
                <Button asChild size="sm" variant="outline" className="shrink-0">
                  <Link href={step.href} aria-label={labels.stepTitles[step.id]}>
                    {labels.open}
                    <ArrowRight className="size-4" aria-hidden="true" />
                  </Link>
                </Button>
              )}
            </li>
          ))}
        </ul>
        <p className="mt-3 text-sm">
          <Link
            href="/setup"
            className="font-medium text-brand-700 underline-offset-4 hover:underline dark:text-brand-300"
          >
            {labels.setupLink}
          </Link>
        </p>
      </CardContent>
    </Card>
  );
}
