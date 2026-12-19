import { connection } from "next/server";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { SetupWelcome } from "@/components/setup/setup-welcome";
import { getServerDictionary } from "@/lib/i18n/server";
import { canUseShelfSetup } from "@/lib/server/shelf-setup";

/**
 * Welcome setup: how would you like to add your products?
 * Catalogue (the existing DGDA catalogue quick-add), shelf by
 * shelf (below), Excel import, or look around first (dismisses
 * the dashboard banner). Needs BOTH the Medicines and Inventory
 * module switches and an Owner/Manager role, like the import;
 * the actions re-check all of it.
 */
export default async function SetupPage() {
  await connection();
  const t = await getServerDictionary();
  const s = t.welcomeSetup;
  const allowed = await canUseShelfSetup();

  if (!allowed) {
    return (
      <div className="min-w-0">
        <PageHeader title={s.title} />
        <Card>
          <CardContent className="p-4 text-sm leading-relaxed text-muted-foreground">
            {s.forbidden}
          </CardContent>
        </Card>
      </div>
    );
  }

  return <SetupWelcome s={s} />;
}
