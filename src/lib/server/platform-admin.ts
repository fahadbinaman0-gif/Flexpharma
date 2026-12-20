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
import { cache } from "react";
import { cacheLife, cacheTag } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { hasDeveloperSession } from "@/lib/server/developer-session";
import {
  adminDisplayState,
  type AdminDisplayState,
} from "@/lib/admin/display";
import {
  AuthError,
  getCurrentUser,
} from "@/lib/server/membership";

/**
 * Tab-to-tab speed (owner 2026-12-19): admin reads are cached on the
 * server with the "seconds" profile (client stale 30s, background
 * revalidate 1s) so switching tabs is instant instead of paying
 * Singapore RPC round trips every tap. The platform-admin guard runs
 * BEFORE the cached fetch on every request; the cached inner fetch
 * uses the service-role client (no cookies inside "use cache") and
 * its result is only ever returned to a verified admin. Mutations
 * call updateTag(ADMIN_DATA_TAG) so the owner's own changes show
 * immediately; external changes appear within ~30s.
 */
export const ADMIN_DATA_TAG = "admin-data";

/** True when the signed-in user has a row in platform_admins. */
export const isPlatformAdmin = cache(async (): Promise<boolean> => {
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
});

/**
 * DB client for admin work: a developer-login session has no
 * Supabase user, so its RPCs run through the service-role client
 * (is_platform_admin() accepts service_role since migration 0050).
 * A Supabase platform-admin session keeps using its own client.
 * Call only AFTER requirePlatformAdmin().
 */
export async function adminDb() {
  if (await hasDeveloperSession()) return createAdminClient();
  return createClient();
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
async function fetchPlatformOverviewCached(): Promise<PlatformOverview> {
  "use cache";
  cacheLife("seconds");
  cacheTag(ADMIN_DATA_TAG);
  const supabase = createAdminClient();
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

export const getPlatformOverview = cache(
  async (): Promise<PlatformOverview> => {
    await requirePlatformAdmin();
    return fetchPlatformOverviewCached();
  },
);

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
async function fetchPharmaciesCached(): Promise<PharmacyListRow[]> {
  "use cache";
  cacheLife("seconds");
  cacheTag(ADMIN_DATA_TAG);
  const supabase = createAdminClient();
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

export const listPharmacies = cache(
  async (): Promise<PharmacyListRow[]> => {
    await requirePlatformAdmin();
    return fetchPharmaciesCached();
  },
);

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
async function fetchSubscriptionsCached(): Promise<SubscriptionListRow[]> {
  "use cache";
  cacheLife("seconds");
  cacheTag(ADMIN_DATA_TAG);
  const supabase = createAdminClient();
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

export const listSubscriptions = cache(
  async (): Promise<SubscriptionListRow[]> => {
    await requirePlatformAdmin();
    return fetchSubscriptionsCached();
  },
);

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
async function fetchSubscriptionPaymentsCached(
  status?: "pending" | "verified" | "rejected",
): Promise<SubscriptionPaymentListRow[]> {
  "use cache";
  cacheLife("seconds");
  cacheTag(ADMIN_DATA_TAG);
  const supabase = createAdminClient();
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

export const listSubscriptionPayments = cache(
  async (
    status?: "pending" | "verified" | "rejected",
  ): Promise<SubscriptionPaymentListRow[]> => {
    await requirePlatformAdmin();
    return fetchSubscriptionPaymentsCached(status);
  },
);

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
async function fetchPlatformAuditLogCached(
  limit = 100,
): Promise<PlatformAuditLogListRow[]> {
  "use cache";
  cacheLife("seconds");
  cacheTag(ADMIN_DATA_TAG);
  const supabase = createAdminClient();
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

export const listPlatformAuditLog = cache(
  async (limit = 100): Promise<PlatformAuditLogListRow[]> => {
    await requirePlatformAdmin();
    return fetchPlatformAuditLogCached(limit);
  },
);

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
async function fetchPlatformSettingsCached(): Promise<PlatformSettingListRow[]> {
  "use cache";
  cacheLife("seconds");
  cacheTag(ADMIN_DATA_TAG);
  const supabase = createAdminClient();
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

export const listPlatformSettings = cache(
  async (): Promise<PlatformSettingListRow[]> => {
    await requirePlatformAdmin();
    return fetchPlatformSettingsCached();
  },
);

/** Throw unless the signed-in user is a platform admin. */
export type PlatformAdminIdentity = {
  email: string | null;
  via: "supabase" | "developer-login";
};

/**
 * Throw unless the caller is a platform admin — either a Supabase
 * session with a platform_admins row (recovery path, always works)
 * or a valid developer username/password session cookie.
 */
export const requirePlatformAdmin = cache(async (): Promise<PlatformAdminIdentity> => {
  const user = await getCurrentUser();
  if (user && (await isPlatformAdmin())) {
    return { email: user.email, via: "supabase" };
  }
  if (await hasDeveloperSession()) {
    return { email: null, via: "developer-login" };
  }
  if (!user) {
    throw new AuthError("unauthenticated", "Please log in to continue.");
  }
  throw new AuthError(
    "forbidden",
    "This area is for the platform administrator only.",
  );
});
