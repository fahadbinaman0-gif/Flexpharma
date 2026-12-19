/**
 * Platform-admin (Developer Panel) guard — server only.
 *
 * A platform admin manages the SaaS itself (all pharmacies,
 * subscriptions, payments). This is separate from the pharmacy roles:
 * a pharmacy Owner is an admin of their own pharmacy only and must
 * never see other pharmacies.
 *
 * The source of truth is the `platform_admins` table (migration 0002).
 * The first admin row is created once by the project owner in the
 * Supabase SQL Editor — there is no public "claim admin" endpoint.
 * The check reads the row through RLS: the table's select policy only
 * returns rows to callers for whom is_platform_admin() is true, so a
 * non-admin simply sees no row. The layout re-checks on every request;
 * the proxy already redirects unauthenticated users to /login.
 */
import { createClient } from "@/lib/supabase/server";
import {
  adminDisplayState,
  type AdminDisplayState,
} from "@/lib/admin/display";
import {
  AuthError,
  getCurrentUser,
  type CurrentUser,
} from "@/lib/server/membership";

/** True when the signed-in user has a row in platform_admins. */
export async function isPlatformAdmin(): Promise<boolean> {
  const user = await getCurrentUser();
  if (!user) return false;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("platform_admins")
    .select("id")
    .eq("user_id", user.id)
    .maybeSingle();
  if (error || !data) return false;
  return true;
}

/** Platform-wide totals shown on the Developer Panel overview (Step 2). */
export type PlatformOverview = {
  total_pharmacies: number;
  total_branches: number;
  total_users: number;
  total_memberships: number;
};

/**
 * Read the platform overview. Admin-only: throws AuthError("forbidden")
 * for anyone without a platform_admins row, and the underlying
 * platform_overview() function enforces the same check in the database.
 * Subscription totals live on the subscriptions page (Step 4).
 */
export async function getPlatformOverview(): Promise<PlatformOverview> {
  await requirePlatformAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("platform_overview");
  if (error || !data || data.length === 0) {
    throw new Error("Could not load the platform overview.");
  }
  const row = data[0];
  return {
    total_pharmacies: row.total_pharmacies,
    total_branches: row.total_branches,
    total_users: row.total_users,
    total_memberships: row.total_memberships,
  };
}

/** One row of the Developer Panel pharmacy list (Step 3). */
export type PharmacyListRow = {
  organization_id: string;
  pharmacy_name: string;
  phone: string;
  address: string | null;
  created_at: string;
  owner_name: string | null;
  owner_email: string | null;
  branch_count: number;
  member_count: number;
};

/**
 * List every pharmacy on the platform with its owner and size.
 * Admin-only, enforced both here and inside list_pharmacies().
 * Subscription status arrives with Step 4 (listSubscriptions below).
 */
export async function listPharmacies(): Promise<PharmacyListRow[]> {
  await requirePlatformAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("list_pharmacies");
  if (error || !data) {
    throw new Error("Could not load the pharmacy list.");
  }
  return data.map((row) => ({
    organization_id: row.organization_id,
    pharmacy_name: row.pharmacy_name,
    phone: row.phone,
    address: row.address,
    created_at: row.created_at,
    owner_name: row.owner_name,
    owner_email: row.owner_email,
    branch_count: row.branch_count,
    member_count: row.member_count,
  }));
}

/** One row of the Developer Panel subscription list (Step 4). */
export type SubscriptionListRow = {
  organization_id: string;
  pharmacy_name: string;
  owner_email: string | null;
  plan: string | null;
  status: string | null;
  trial_ends_at: string | null;
  current_period_end: string | null;
};

/**
 * List every pharmacy's subscription. Admin-only, enforced both here
 * and inside list_subscriptions().
 */
export async function listSubscriptions(): Promise<SubscriptionListRow[]> {
  await requirePlatformAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("list_subscriptions");
  if (error || !data) {
    throw new Error("Could not load the subscription list.");
  }
  return data.map((row) => ({
    organization_id: row.organization_id,
    pharmacy_name: row.pharmacy_name,
    owner_email: row.owner_email,
    plan: row.plan,
    status: row.status,
    trial_ends_at: row.trial_ends_at,
    current_period_end: row.current_period_end,
  }));
}

/** A subscription row plus its derived display state (grace/locked). */
export type AnnotatedSubscriptionRow = SubscriptionListRow & {
  displayState: AdminDisplayState;
  daysLeft: number | null;
};

/**
 * Annotate subscription rows with the display state the admin acts
 * on. Lives server-side because it reads the clock (Date.now() is
 * forbidden during component render — same reason as
 * listTrialsEndingSoon below).
 */
export function annotateSubscriptions(
  rows: SubscriptionListRow[],
): AnnotatedSubscriptionRow[] {
  const now = new Date();
  return rows.map((row) => {
    const { state, daysLeft } = adminDisplayState(row, now);
    return { ...row, displayState: state, daysLeft };
  });
}

const MS_PER_DAY = 86_400_000;

/**
 * Trials ending within `days` (default 7), soonest first.
 *
 * This lives in a server function — not in a component — because
 * `Date.now()` is impure and the linter forbids calling it during a
 * component render. The overview page just awaits the result.
 *
 * Pass the already-fetched subscription rows when the caller has
 * them: otherwise this would call list_subscriptions() a second time
 * for the same data (the overview page used to do exactly that, one
 * wasted round trip on every load).
 */
export async function listTrialsEndingSoon(
  rows?: SubscriptionListRow[],
  days = 7,
): Promise<SubscriptionListRow[]> {
  const subscriptions = rows ?? (await listSubscriptions());
  const now = Date.now();
  return subscriptions
    .filter((row) => {
      if (row.status !== "trial" || !row.trial_ends_at) return false;
      const daysLeft =
        (new Date(row.trial_ends_at).getTime() - now) / MS_PER_DAY;
      return daysLeft >= 0 && daysLeft <= days;
    })
    .sort((a, b) =>
      (a.trial_ends_at ?? "").localeCompare(b.trial_ends_at ?? ""),
    );
}

/** One row of the Developer Panel subscription-payment list (Step 4). */
export type SubscriptionPaymentListRow = {
  payment_id: string;
  organization_id: string;
  pharmacy_name: string;
  plan: string;
  amount: number;
  method: string;
  trx_id: string;
  status: string;
  submitted_email: string | null;
  created_at: string;
};

/**
 * List subscription payments, optionally filtered by status.
 * Admin-only, enforced both here and inside
 * list_subscription_payments().
 */
export async function listSubscriptionPayments(
  status?: "pending" | "verified" | "rejected",
): Promise<SubscriptionPaymentListRow[]> {
  await requirePlatformAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("list_subscription_payments", {
    p_status: status ?? null,
  });
  if (error || !data) {
    throw new Error("Could not load the subscription payments.");
  }
  return data.map((row) => ({
    payment_id: row.payment_id,
    organization_id: row.organization_id,
    pharmacy_name: row.pharmacy_name,
    plan: row.plan,
    amount: row.amount,
    method: row.method,
    trx_id: row.trx_id,
    status: row.status,
    submitted_email: row.submitted_email,
    created_at: row.created_at,
  }));
}

/** One row of the Developer Panel audit log (Step 5). */
export type PlatformAuditLogListRow = {
  id: string;
  actor_email: string | null;
  action: string;
  target_type: string | null;
  target_id: string | null;
  details: Record<string, unknown> | null;
  created_at: string;
};

/**
 * List platform-admin audit rows, newest first (default 100).
 * Admin-only, enforced both here and inside list_platform_audit_log().
 */
export async function listPlatformAuditLog(
  limit = 100,
): Promise<PlatformAuditLogListRow[]> {
  await requirePlatformAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("list_platform_audit_log", {
    p_limit: limit,
  });
  if (error || !data) {
    throw new Error("Could not load the audit log.");
  }
  return data.map((row) => ({
    id: row.id,
    actor_email: row.actor_email,
    action: row.action,
    target_type: row.target_type,
    target_id: row.target_id,
    details:
      row.details && typeof row.details === "object"
        ? (row.details as Record<string, unknown>)
        : null,
    created_at: row.created_at,
  }));
}

/** One platform setting (Step 5): key + numeric value in days. */
export type PlatformSettingListRow = {
  key: string;
  value: number;
  updated_at: string;
};

/**
 * List the platform settings. Admin-only, enforced both here and
 * inside list_platform_settings().
 */
export async function listPlatformSettings(): Promise<PlatformSettingListRow[]> {
  await requirePlatformAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("list_platform_settings");
  if (error || !data) {
    throw new Error("Could not load the platform settings.");
  }
  return data.map((row) => ({
    key: row.key,
    value: typeof row.value === "number" ? row.value : Number(row.value),
    updated_at: row.updated_at,
  }));
}

/** Throw unless the signed-in user is a platform admin. */
export async function requirePlatformAdmin(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) {
    throw new AuthError("unauthenticated", "Please log in to continue.");
  }
  if (!(await isPlatformAdmin())) {
    throw new AuthError(
      "forbidden",
      "This area is for the platform administrator only.",
    );
  }
  return user;
}
