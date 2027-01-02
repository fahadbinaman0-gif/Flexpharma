/**
 * Server-side membership + authorization helpers (the DAL for Phase 2).
 *
 * Every helper here:
 *  1. loads the user with supabase.auth.getUser() (token validated
 *     against Supabase — a raw session cookie is never trusted), then
 *  2. loads that user's ACTIVE memberships from the database, and
 *  3. checks roles against those memberships.
 *
 * An organization_id supplied by the browser is NEVER used as authority:
 * callers either pass no id (the user's own membership is resolved) or
 * pass an id that is validated against the membership list first.
 * All functions return null / throw a typed AuthError the caller turns
 * into a redirect or a safe error message — internals are never leaked.
 */
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { canPerformForOrg, getModuleAccess } from "@/lib/server/module-access";
import { isToggleableModule } from "@/lib/modules";
import {
  branchBelongsToOrganization,
  findMembership,
  getActiveMembership,
  type Permission,
} from "@/lib/server/permissions";
import type { ErrorCode } from "@/lib/server/error-mapping";
import type {
  AppRole,
  BranchRow,
  MembershipWithOrganization,
  OrganizationRow,
} from "@/lib/supabase/database.types";

export class AuthError extends Error {
  readonly code: "not-configured" | "unauthenticated" | "no-membership" | "forbidden";
  /**
   * Stable errors.* code for the user-facing message (Area C5).
   * Actions that catch AuthError return fail(error.errorCode) so
   * Bangla mode never shows the English `message` (kept for logs
   * and tests). Derived from `code` when not given explicitly.
   */
  readonly errorCode: ErrorCode;
  constructor(
    code: AuthError["code"],
    message: string,
    errorCode?: ErrorCode,
  ) {
    super(message);
    this.code = code;
    this.errorCode =
      errorCode ??
      (code === "not-configured"
        ? "notConfigured"
        : code === "unauthenticated"
          ? "unauthenticated"
          : "forbidden");
  }
}

export function requireConfigured(): void {
  if (!isSupabaseConfigured()) {
    throw new AuthError(
      "not-configured",
      "Supabase is not configured yet. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.",
    );
  }
}

export interface CurrentUser {
  id: string;
  email: string | null;
  fullName: string | null;
}

/** Validate the session and return the user, or null when not signed in. */
/**
 * The signed-in user, cached per request (React cache()): the dashboard
 * layout, the membership lookups and every server action all ask for
 * the user, and without this each ask costs its own round trip to
 * Supabase Auth. Within one request the session cannot change, so one
 * validated answer is shared; a new request re-validates. (The proxy
 * does its own cheap session-presence check — see src/proxy.ts.)
 */
export const getCurrentUser = cache(
  async (): Promise<CurrentUser | null> => {
    if (!isSupabaseConfigured()) return null;
    const supabase = await createClient();
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) return null;
    return {
      id: data.user.id,
      email: data.user.email ?? null,
      fullName:
        (data.user.user_metadata?.full_name as string | undefined) ?? null,
    };
  },
);

/**
 * All ACTIVE memberships of the signed-in user, with their
 * organizations. Cached per request (React cache()): a POS sale
 * asked for the membership three times (permission, subscription,
 * branch check) and each ask was its own database round trip
 * before the sale RPC could start — the counter waited on all of
 * them ("Completing sale…" slow, owner 2026-12-19). Within one
 * request the membership cannot change, so one answer is shared;
 * a new request re-reads.
 */
export const getMemberships = cache(
  async (): Promise<MembershipWithOrganization[]> => {
  const supabase = await createClient();
  // Validate the token with Supabase Auth AND read memberships
  // in parallel (owner 2027-01-01, Complete sale slow): the
  // membership query needs only the session user id from the
  // cookie, and RLS validates the JWT itself in Postgres, so
  // starting it before getUser() returns costs no safety —
  // the rows are only handed back after getUser() confirms
  // the same user. Serially this was two round trips before
  // every sale/page check could even start.
  const userPromise = getCurrentUser();
  const {
    data: { session },
  } = await supabase.auth.getSession();
  const sessionUserId = session?.user?.id;
  if (!sessionUserId) {
    await userPromise;
    return [];
  }
  const load = () =>
    supabase
      .from("memberships")
      .select(
        "*, organizations(id, name, phone, address, drug_license_no, proprietor_name, email, opening_hours, invoice_settings, status)",
      )
      .eq("user_id", sessionUserId)
      .eq("status", "active");
  let { data, error } = await load();
  if (error) {
    // One retry on a transient read failure (2026-12-31): an
    // error here used to read as "no membership" and refuse
    // the sale/page even though the membership exists.
    await new Promise((resolve) => setTimeout(resolve, 300));
    ({ data, error } = await load());
  }
    const user = await userPromise;
    if (!user || user.id !== sessionUserId) return [];
    if (error || !data) return [];
    return data as unknown as MembershipWithOrganization[];
  },
);

/** The user's pharmacy membership (MVP: the first active one). */
export async function getActiveMembershipForUser(): Promise<MembershipWithOrganization | null> {
  const memberships = await getMemberships();
  const active = getActiveMembership(memberships);
  if (!active) return null;
  return memberships.find((m) => m.id === (active as MembershipWithOrganization).id)
    ?? (active as MembershipWithOrganization);
}

/** Throw unless signed in; used by layouts and server actions. */
export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) {
    throw new AuthError("unauthenticated", "Please log in to continue.");
  }
  return user;
}

/** Throw unless signed in AND a member of a pharmacy. */
export async function requireMembership(): Promise<{
  user: CurrentUser;
  membership: MembershipWithOrganization;
  organization: OrganizationRow;
}> {
  // User + membership resolve in parallel: both read the same cached
  // getCurrentUser(), so this costs one Auth round trip, not two.
  const [user, membership] = await Promise.all([
    requireUser(),
    getActiveMembershipForUser(),
  ]);
  if (!membership) {
    throw new AuthError(
      "no-membership",
      "Create your pharmacy first to continue.",
    );
  }
  return { user, membership, organization: membership.organizations as unknown as OrganizationRow };
}

/**
 * Throw unless the user has `permission` in their pharmacy.
 * Staff are therefore blocked from owner-only areas (Settings, staff
 * management, subscription) by this check, not by hiding a link.
 *
 * For the eight toggleable modules the Owner's switch is also
 * consulted (migration 0027): a Manager or Staff member whose module
 * the Owner switched off is refused here, so the toggle is enforced
 * in every server action and gated page — not only in the sidebar.
 * Owners skip the extra read: they always have everything.
 */
export async function requirePermission(permission: Permission): Promise<{
  user: CurrentUser;
  membership: MembershipWithOrganization;
  organization: OrganizationRow;
}> {
  const ctx = await requireMembership();
  // The Owner's module switch is the authority for toggleable
  // modules (migration 0027): it can switch ON a module the role
  // does not have by default — e.g. give Staff the Medicines module
  // so staff can add new medicines — and switch OFF one the role
  // has. The old static-role check ran first and threw before the
  // switch was ever consulted, so a Staff member whose Owner had
  // switched Medicines ON could open the module but every action
  // inside refused. Non-toggleable permissions (Owner-only) still
  // follow the static role matrix through canPerformForOrg.
  const allowed = await canPerformForOrg(
    ctx.organization.id,
    ctx.membership.role,
    permission,
  );
  if (!allowed) {
    const overrides = await getModuleAccess(
      ctx.organization.id,
      ctx.membership.role,
    );
    const switchedOff =
      isToggleableModule(permission) && overrides[permission] === false;
    throw new AuthError(
      "forbidden",
      switchedOff
        ? "The pharmacy owner switched off this module for your role."
        : "Your role does not allow this. Ask the pharmacy owner.",
      switchedOff ? "moduleDisabled" : "forbidden",
    );
  }
  return ctx;
}

export async function requireOwnerRole(): ReturnType<typeof requirePermission> {
  return requirePermission("settings.manage");
}

/**
 * Verify a branch belongs to the user's organization. Loads the branch
 * from the database (RLS already restricts it to members) and checks
 * organization_id against the resolved membership — never trusts the
 * branch_id alone.
 */
export async function verifyBranchOwnership(branchId: string): Promise<BranchRow> {
  const supabase = await createClient();
  // Membership and branch read in parallel (owner 2027-01-01):
  // RLS already scopes the branch row to members, and the
  // organization comparison below still decides ownership —
  // serially this added a round trip to every sale.
  const [ctx, { data, error }] = await Promise.all([
    requireMembership(),
    supabase
      .from("branches")
      .select("id, organization_id, name, address, phone, is_default, created_at, updated_at")
      .eq("id", branchId)
      .single(),
  ]);
  if (error || !data) {
    throw new AuthError("forbidden", "Branch not found in your pharmacy.", "branchNotFound");
  }
  const branch = data as BranchRow;
  if (!branchBelongsToOrganization(branch.organization_id, ctx.organization.id)) {
    throw new AuthError("forbidden", "That branch does not belong to your pharmacy.", "branchNotYours");
  }
  return branch;
}

/** Validate a browser-supplied organization_id against memberships. */
export async function resolveOrganization(
  organizationId: string,
): Promise<MembershipWithOrganization> {
  const memberships = await getMemberships();
  const found = findMembership(memberships, organizationId);
  if (!found) {
    throw new AuthError(
      "forbidden",
      "You do not belong to that pharmacy.",
    );
  }
  return found as MembershipWithOrganization;
}

/** Role of the signed-in user in their pharmacy (null when no membership). */
export async function getCurrentRole(): Promise<AppRole | null> {
  const membership = await getActiveMembershipForUser();
  return membership?.role ?? null;
}

/** Redirect helpers for layouts (throw redirect, per Next.js convention). */
export async function redirectIfUnauthenticated(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

export async function redirectIfNoMembership(): Promise<void> {
  const membership = await getActiveMembershipForUser();
  if (!membership) redirect("/create-pharmacy");
}
