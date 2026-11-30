import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { listPlatformAuditLog } from "@/lib/server/platform-admin";
import { formatDateTimeBD } from "@/lib/dates";
import { formatBDT } from "@/lib/money";

/** Developer Panel — Audit log (Step 5). Newest first, latest 100. */
export default async function AdminAuditPage() {
  const rows = await listPlatformAuditLog(100);

  return (
    <div>
      <PageHeader
        title="Audit log"
        description="Every platform-admin action, newest first. Payment verifications, rejections and setting changes are recorded here."
      />

      {rows.length === 0 ? (
        <Card>
          <CardContent className="pt-6 text-sm leading-relaxed text-muted-foreground">
            No admin actions recorded yet. The first entry appears when a
            subscription payment is verified or rejected, or a platform
            setting is changed.
          </CardContent>
        </Card>
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b text-muted-foreground">
                  <th scope="col" className="px-4 py-3 font-medium">
                    Time
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Admin
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Action
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Details
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id} className="border-b last:border-0">
                    <td className="px-4 py-3 whitespace-nowrap">
                      {formatDateTimeBD(row.created_at)}
                    </td>
                    <td className="px-4 py-3">{row.actor_email ?? "—"}</td>
                    <td className="px-4 py-3 font-medium">
                      {humanAction(row.action)}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {formatDetails(row.details)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}

function humanAction(action: string): string {
  switch (action) {
    case "subscription_payment.verified":
      return "Payment verified";
    case "subscription_payment.rejected":
      return "Payment rejected";
    case "platform_setting.updated":
      return "Setting changed";
    default:
      return action;
  }
}

function formatDetails(details: Record<string, unknown> | null): string {
  if (!details) return "—";
  const plan = details.plan;
  const amount = details.amount;
  if (typeof plan === "string" && typeof amount === "number") {
    const method = typeof details.method === "string" ? ` · ${details.method}` : "";
    const trx = typeof details.trx_id === "string" ? ` · ${details.trx_id}` : "";
    return `${plan} · ${formatBDT(amount)}${method}${trx}`;
  }
  if (typeof details.key === "string" && details.value !== undefined) {
    return `${details.key} = ${String(details.value)}`;
  }
  return JSON.stringify(details);
}
