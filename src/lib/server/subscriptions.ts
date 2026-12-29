import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { AuthError, requireMembership } from "@/lib/server/membership";
import {
  GRACE_DAYS,
  subscriptionEnforcement,
} from "@/lib/subscriptions/plans";
import type {
  SubscriptionPaymentRow,
  SubscriptionRow,
} from "@/lib/supabase/database.types";

/**
 * Subscription read helpers (server only). The pharmacy reads only
 * its own subscription and payments, resolved from the authenticated
 * membership. Platform-admin reads live in platform-admin.ts.
 */
/**
 * Cached per request: the layout banner, the write guard and plan
 * limits all ask in the same request.
 */
export const getMySubscription = cache(
  async (): Promise<SubscriptionRow | null> => {
  const { organization } = await requireMembership();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("subscriptions")
    .select("*")
    .eq("organization_id", organization.id)
    .single();
    if (error || !data) return null;
    return data as SubscriptionRow;
  },
);

export async function listMySubscriptionPayments(): Promise<
  SubscriptionPaymentRow[]
> {
  const { organization } = await requireMembership();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("subscription_payments")
    .select("*")
    .eq("organization_id", organization.id)
    .order("created_at", { ascending: false });
  if (error || !data) return [];
  return data as SubscriptionPaymentRow[];
}

/**
 * Throw unless the pharmacy may still write business data.
 * Used by the write Server Actions (sales, purchases, medicines,
 * batches, stock adjustments, expenses) so a locked pharmacy cannot
 * keep operating through a direct action call after the dashboard
 * layout has hidden the pages. Grace ("ok" here — the 7-day warning
 * period) still passes: the warning is shown by the layout, not by
 * blocking work. The renewal path (submit a subscription payment)
 * must NOT call this — paying is how a locked pharmacy gets back in.
 */
export async function requireUsableSubscription(): Promise<void> {
  const subscription = await getMySubscription();
  const { state } = subscriptionEnforcement(subscription, new Date());
  if (state === "locked") {
    throw new AuthError(
      "forbidden",
      `Your subscription has expired and the ${GRACE_DAYS}-day grace period has passed. Renew it from Settings to keep using the app.`,
      "subscriptionLocked",
    );
  }
}
