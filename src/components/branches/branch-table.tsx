import { GitBranch, MapPin, Phone } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import type { BranchRow } from "@/lib/supabase/database.types";
import { setDefaultBranchFormAction } from "@/lib/server/branch-actions";
import { getServerDictionary } from "@/lib/i18n/server";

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
      <Card>
        <CardContent className="p-5 text-sm text-muted-foreground">
          {t.branches.noBranches}
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {branches.map((branch) => (
        <Card key={branch.id} className={branch.is_default ? "border-brand-600" : undefined}>
          <CardContent className="flex h-full flex-col gap-3 p-4">
            <div className="flex items-center gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700 dark:bg-brand-950/60 dark:text-brand-300">
                <GitBranch className="size-5" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1 break-words text-[15px] font-semibold leading-snug">
                {branch.name}
              </span>
              {branch.is_default ? <Badge>{t.branches.defaultBadge}</Badge> : null}
            </div>
            <div className="flex flex-col gap-1.5 text-[13px] text-muted-foreground">
              <span className="flex min-w-0 items-start gap-2">
                <MapPin className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                <span className="min-w-0 break-words">{branch.address ?? "—"}</span>
              </span>
              <span className="flex min-w-0 items-start gap-2">
                <Phone className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                <span className="min-w-0 break-words">{branch.phone ?? "—"}</span>
              </span>
            </div>
            {!branch.is_default ? (
              <form action={setDefaultBranchFormAction.bind(null, branch.id)} className="mt-auto">
                <Button type="submit" variant="secondary" size="sm" className="w-full sm:w-auto">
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
