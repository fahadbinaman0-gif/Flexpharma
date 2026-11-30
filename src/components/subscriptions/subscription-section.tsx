import { Card, CardContent } from "@/components/ui/card";
import { SubscriptionPaymentForm } from "@/components/subscriptions/subscription-payment-form";
import {
  getMySubscription,
  listMySubscriptionPayments,
} from "@/lib/server/subscriptions";
import { formatBDT } from "@/lib/money";
import { formatDateBD } from "@/lib/dates";

/**
 * Subscription section on the Settings page (Step 4, pharmacy side).
 * Owner-only — the Settings page already enforces settings.manage.
 * Shows the current plan and trial / paid-until date, the payment
 * history, and the form to submit a manual bKash / Nagad / bank
 * payment for verification.
 */
export async function SubscriptionSection() {
  const [subscription, payments] = await Promise.all([
    getMySubscription(),
    listMySubscriptionPayments(),
  ]);

  return (
    <div className="mb-6">
      <h2 className="mb-3 text-base font-semibold">Subscription</h2>
      <div className="mb-4 grid gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="pt-6">
            <p className="text-xs text-muted-foreground">Plan</p>
            <p className="mt-1 font-medium capitalize">
              {subscription?.plan ?? "—"}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <p className="text-xs text-muted-foreground">Status</p>
            <p className="mt-1 font-medium capitalize">
              {subscription?.status ?? "—"}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <p className="text-xs text-muted-foreground">
              {subscription?.status === "trial" ? "Trial ends" : "Paid until"}
            </p>
            <p className="mt-1 font-medium">
              {subscription?.status === "trial" && subscription.trial_ends_at
                ? formatDateBD(subscription.trial_ends_at)
                : subscription?.current_period_end
                  ? formatDateBD(subscription.current_period_end)
                  : "—"}
            </p>
          </CardContent>
        </Card>
      </div>

      <Card className="mb-4">
        <CardContent className="pt-6">
          <SubscriptionPaymentForm />
        </CardContent>
      </Card>

      <h3 className="mb-3 text-sm font-semibold">Payment history</h3>
      {payments.length === 0 ? (
        <Card>
          <CardContent className="pt-6 text-sm leading-relaxed text-muted-foreground">
            No payments submitted yet.
          </CardContent>
        </Card>
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b text-muted-foreground">
                  <th scope="col" className="px-4 py-3 font-medium">
                    Date
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Plan
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Method
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Transaction ID
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium text-right">
                    Amount
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody>
                {payments.map((payment) => (
                  <tr key={payment.id} className="border-b last:border-0">
                    <td className="px-4 py-3">
                      {formatDateBD(payment.created_at)}
                    </td>
                    <td className="px-4 py-3 capitalize">{payment.plan}</td>
                    <td className="px-4 py-3 capitalize">{payment.method}</td>
                    <td className="px-4 py-3">{payment.trx_id}</td>
                    <td className="px-4 py-3 text-right">
                      {formatBDT(payment.amount)}
                    </td>
                    <td className="px-4 py-3 capitalize">{payment.status}</td>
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
