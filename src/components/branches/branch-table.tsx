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
        <CardContent className="pt-6 text-sm leading-relaxed text-muted-foreground">
          {t.branches.noBranches}
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b text-muted-foreground">
              <th scope="col" className="px-4 py-3 font-medium">
                {t.branches.branchName}
              </th>
              <th scope="col" className="px-4 py-3 font-medium">
                {t.branches.addressHeader}
              </th>
              <th scope="col" className="px-4 py-3 font-medium">
                {t.branches.phoneHeader}
              </th>
              <th scope="col" className="px-4 py-3 font-medium">
                {t.branches.defaultHeader}
              </th>
              <th scope="col" className="px-4 py-3 font-medium">
                <span className="sr-only">{t.common.actions}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {branches.map((branch) => (
              <tr key={branch.id} className="border-b last:border-0">
                <td className="px-4 py-3 font-medium">{branch.name}</td>
                <td className="px-4 py-3">{branch.address ?? "—"}</td>
                <td className="px-4 py-3">{branch.phone ?? "—"}</td>
                <td className="px-4 py-3">
                  {branch.is_default ? (
                    <Badge>{t.branches.defaultBadge}</Badge>
                  ) : null}
                </td>
                <td className="px-4 py-3">
                  {branch.is_default ? null : (
                    <form
                      action={setDefaultBranchFormAction.bind(null, branch.id)}
                    >
                      <Button type="submit" variant="secondary" size="sm">
                        {t.branches.setDefault}
                      </Button>
                    </form>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
