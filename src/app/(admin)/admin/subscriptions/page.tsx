import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/layout/page-header";
import {
  listSubscriptionPayments,
  listSubscriptions,
} from "@/lib/server/platform-admin";
import {
  setSubscriptionEndFormAction,
  verifySubscriptionPaymentFormAction,
} from "@/lib/server/subscription-actions";
import { formatBDT } from "@/lib/money";
import { formatDateBD } from "@/lib/dates";

/**
 * Developer Panel — Subscriptions (Step 4, end-date control added
 * 2026-12-01, migration 0030).
 * Every pharmacy's plan and status, plus the manual-payment queue:
 * bKash / Nagad / bank payments the pharmacy submitted, waiting for
 * the admin to check the real money and verify or reject.
 * Approving activates the subscription for the subscription_period_days
 * platform setting (30 days by default) from now.
 * The admin can also change ONE pharmacy's end date directly in the
 * table — extend or shorten — trial or active subscriptions only.
 * The new end is 23:59:59 Dhaka time on the chosen day, and the change
 * is written to the audit log.
 */

/** Status badge colour: trial is neutral, active is green, the rest are red. */
function statusVariant(
  status: string | null,
): "default" | "secondary" | "destructive" {
  if (status === "active") return "default";
  if (status === "trial") return "secondary";
  return "destructive";
}

/** A timestamptz as a YYYY-MM-DD date-input value in Dhaka time. */
function toDhakaDateInput(value: string | null): string {
  if (!value) return "";
  return new Date(value).toLocaleDateString("en-CA", {
    timeZone: "Asia/Dhaka",
  });
}

export default async function AdminSubscriptionsPage() {
  const [subscriptions, pendingPayments] = await Promise.all([
    listSubscriptions(),
    listSubscriptionPayments("pending"),
  ]);
  const pendingCount = pendingPayments.length;
  const trialCount = subscriptions.filter((s) => s.status === "trial").length;
  const activeCount = subscriptions.filter(
    (s) => s.status === "active",
  ).length;

  return (
    <div>
      <PageHeader
        title="Subscriptions"
        description="Plans, trial status and manual payments (bKash / Nagad / bank). Verify a payment only after checking the real money received."
      />

      <div className="mb-4 grid gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="pt-6">
            <p className="text-3xl font-bold tracking-tight">{trialCount}</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Pharmacies on trial
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <p className="text-3xl font-bold tracking-tight">{activeCount}</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Paid &amp; active
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <p className="text-3xl font-bold tracking-tight">
              {pendingCount}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              Payments waiting
            </p>
          </CardContent>
        </Card>
      </div>

      <h2 className="mb-3 text-base font-semibold">Pharmacies</h2>
      {subscriptions.length === 0 ? (
        <Card>
          <CardContent className="pt-6 text-sm leading-relaxed text-muted-foreground">
            No pharmacies yet.
          </CardContent>
        </Card>
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b text-muted-foreground">
                  <th scope="col" className="px-4 py-3 font-medium">
                    Pharmacy
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Owner
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Plan
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Status
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Trial ends / Paid until
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    New end date
                  </th>
                </tr>
              </thead>
              <tbody>
                {subscriptions.map((row) => (
                  <tr key={row.organization_id} className="border-b last:border-0">
                    <td className="px-4 py-3 font-medium">{row.pharmacy_name}</td>
                    <td className="px-4 py-3">{row.owner_email ?? "—"}</td>
                    <td className="px-4 py-3 capitalize">{row.plan ?? "—"}</td>
                    <td className="px-4 py-3">
                      {row.status ? (
                        <Badge variant={statusVariant(row.status)}>
                          {row.status}
                        </Badge>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {row.status === "trial" && row.trial_ends_at
                        ? `Trial until ${formatDateBD(row.trial_ends_at)}`
                        : row.current_period_end
                          ? formatDateBD(row.current_period_end)
                          : "—"}
                    </td>
                    <td className="px-4 py-3">
                      {row.status === "trial" || row.status === "active" ? (
                        <form
                          action={setSubscriptionEndFormAction.bind(
                            null,
                            row.organization_id,
                          )}
                          className="flex items-center gap-2"
                        >
                          <Input
                            type="date"
                            name="newEndDate"
                            aria-label={`New end date for ${row.pharmacy_name}`}
                            defaultValue={toDhakaDateInput(
                              row.status === "trial"
                                ? row.trial_ends_at
                                : row.current_period_end,
                            )}
                            required
                            className="h-9 w-40"
                          />
                          <Button type="submit" size="sm">
                            Save
                          </Button>
                        </form>
                      ) : (
                        "—"
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <h2 className="mb-3 mt-8 text-base font-semibold">
        Pending payments ({pendingCount})
      </h2>
      {pendingCount === 0 ? (
        <Card>
          <CardContent className="pt-6 text-sm leading-relaxed text-muted-foreground">
            No payments waiting for verification.
          </CardContent>
        </Card>
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b text-muted-foreground">
                  <th scope="col" className="px-4 py-3 font-medium">
                    Pharmacy
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Plan
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium text-right">
                    Amount
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Method
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Transaction ID
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Submitted
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Action
                  </th>
                </tr>
              </thead>
              <tbody>
                {pendingPayments.map((payment) => (
                  <tr key={payment.payment_id} className="border-b last:border-0">
                    <td className="px-4 py-3 font-medium">
                      {payment.pharmacy_name}
                    </td>
                    <td className="px-4 py-3 capitalize">{payment.plan}</td>
                    <td className="px-4 py-3 text-right">
                      {formatBDT(payment.amount)}
                    </td>
                    <td className="px-4 py-3 capitalize">{payment.method}</td>
                    <td className="px-4 py-3">{payment.trx_id}</td>
                    <td className="px-4 py-3">
                      {formatDateBD(payment.created_at)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex gap-2">
                        <form
                          action={verifySubscriptionPaymentFormAction.bind(
                            null,
                            payment.payment_id,
                            true,
                          )}
                        >
                          <Button type="submit" size="sm">
                            Verify
                          </Button>
                        </form>
                        <form
                          action={verifySubscriptionPaymentFormAction.bind(
                            null,
                            payment.payment_id,
                            false,
                          )}
                        >
                          <Button type="submit" size="sm" variant="destructive">
                            Reject
                          </Button>
                        </form>
                      </div>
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
