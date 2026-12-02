import { Card, CardContent } from "@/components/ui/card";
import { SubscriptionPaymentForm } from "@/components/subscriptions/subscription-payment-form";
import {
  getMySubscription,
  listMySubscriptionPayments,
} from "@/lib/server/subscriptions";
import { formatBDT } from "@/lib/money";
import { formatDateBD } from "@/lib/dates";
import { getServerDictionary } from "@/lib/i18n/server";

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
  const t = await getServerDictionary();
  const statusLabel = subscription
    ? t.subscription.statuses[
        subscription.status as keyof typeof t.subscription.statuses
      ]
    : "—";

  return (
    <div className="mb-6">
      <h2 className="mb-3 text-base font-semibold">{t.subscription.title}</h2>
      <div className="mb-4 grid gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="pt-6">
            <p className="text-xs text-muted-foreground">
              {t.subscription.plan}
            </p>
            <p className="mt-1 font-medium capitalize">
              {subscription?.plan ?? "—"}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <p className="text-xs text-muted-foreground">
              {t.subscription.status}
            </p>
            <p className="mt-1 font-medium">{statusLabel}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <p className="text-xs text-muted-foreground">
              {subscription?.status === "trial"
                ? t.subscription.trialEnds
                : t.subscription.paidUntil}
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

      <h3 className="mb-3 text-sm font-semibold">
        {t.subscription.paymentHistory}
      </h3>
      {payments.length === 0 ? (
        <Card>
          <CardContent className="pt-6 text-sm leading-relaxed text-muted-foreground">
            {t.subscription.noPayments}
          </CardContent>
        </Card>
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b text-muted-foreground">
                  <th scope="col" className="px-4 py-3 font-medium">
                    {t.sales.date}
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    {t.subscription.plan}
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    {t.subscription.method}
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    {t.subscription.trxId}
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium text-right">
                    {t.subscription.amount}
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    {t.subscription.status}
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
