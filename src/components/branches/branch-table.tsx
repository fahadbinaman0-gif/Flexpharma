import { GitBranch, MapPin, Phone } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import type { BranchRow } from "@/lib/supabase/database.types";
import { setDefaultBranchFormAction } from "@/lib/server/branch-actions";
import { getServerDictionary } from "@/lib/i18n/server";
import { formatPhoneDisplay } from "@/lib/phone-display";

/**
 * Branch table (Phase 12) — server-rendered, Owner + Manager.
 *
 * The set-default button is a direct Server Action reference (.bind),
 * never an inline wrapper (see the form-action rule in
 * branch-actions.ts). The default branch has no button — it is already
 * the default.
 */
export async function BranchTable({ branches }: { branches: BranchRow[] }) {
  const t = await getServerDictionary();
  if (branches.length === 0) {
    return (
      <Card className="rounded-[1.5rem] border-slate-200/80 bg-gradient-to-b from-white to-slate-50/70 shadow-[0_16px_36px_-20px_rgb(10_43_67/0.35)] dark:border-white/10 dark:from-slate-900 dark:to-slate-950">
        <CardContent className="p-5 text-sm text-muted-foreground">
          {t.branches.noBranches}
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {branches.map((branch) => (
        <Card key={branch.id} className={branch.is_default ? "relative overflow-hidden rounded-[1.5rem] border-teal-300/70 bg-gradient-to-br from-white via-white to-teal-50/80 shadow-[0_18px_40px_-20px_rgb(13_122_110/0.55)] ring-1 ring-teal-200/60 dark:border-teal-800 dark:from-slate-900 dark:via-slate-900 dark:to-teal-950/50 dark:ring-teal-900" : "relative overflow-hidden rounded-[1.5rem] border-slate-200/80 bg-gradient-to-b from-white to-slate-50/70 shadow-[0_16px_36px_-20px_rgb(10_43_67/0.35)] dark:border-white/10 dark:from-slate-900 dark:to-slate-950"}>
          <CardContent className="flex h-full flex-col gap-3 p-4">
            <div className="flex items-center gap-3">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-[0.9rem] bg-gradient-to-br from-[#0d9488] to-[#0f766e] text-white shadow-lg ring-1 ring-inset ring-teal-200/60 [box-shadow:inset_0_1px_0_rgb(255_255_255/0.35),0_8px_16px_-8px_rgb(10_43_67/0.55)]">
                <GitBranch className="size-5" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1 break-words text-[15px] font-semibold leading-snug">
                {branch.name}
              </span>
              {branch.is_default ? <Badge className="shrink-0 rounded-full bg-gradient-to-r from-teal-600 to-emerald-600 px-3 py-1 text-white shadow-sm">{t.branches.defaultBadge}</Badge> : null}
            </div>
            <div className="flex flex-col gap-1.5 text-[13px] text-muted-foreground">
              <span className="flex min-w-0 items-start gap-2">
                <MapPin className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                <span className="min-w-0 break-words">{branch.address ?? "—"}</span>
              </span>
              <span className="flex min-w-0 items-start gap-2">
                <Phone className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                <span className="min-w-0 break-words">{branch.phone ? formatPhoneDisplay(branch.phone) : "—"}</span>
              </span>
            </div>
            {!branch.is_default ? (
              <form action={setDefaultBranchFormAction.bind(null, branch.id)} className="mt-auto">
                <Button type="submit" variant="secondary" size="sm" className="h-10 w-full rounded-xl border border-slate-200 bg-white font-semibold shadow-sm dark:border-white/10 dark:bg-white/5 sm:w-auto">
                  {t.branches.setDefault}
                </Button>
              </form>
            ) : null}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
