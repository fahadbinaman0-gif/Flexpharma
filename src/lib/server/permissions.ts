/**
 * Role-based permissions (Phase 0 §6 permission matrix).
 *
 * These are PURE functions over a role + a membership list — no database,
 * no session — so they are unit-testable without a live Supabase project.
 * Server code always calls them with the role resolved from the user's
 * authenticated membership (src/lib/server/membership.ts); a role sent by
 * the browser is never trusted.
 */
import type { AppRole, MembershipRow } from "@/lib/supabase/database.types";

export const ROLES: AppRole[] = ["owner", "manager", "staff"];

/** Capabilities from the Phase 0 matrix. Finer-grained permissions can be added later. */
export type Permission =
  | "pos.sell"
  | "medicines.manage"
  | "inventory.manage"
  | "purchases.manage"
  | "suppliers.manage"
  | "customers.manage"
  | "expenses.manage"
  | "reports.view"
  | "reports.viewAll"
  | "staff.manage"
  | "settings.manage"
  | "subscription.manage";

const ROLE_PERMISSIONS: Record<AppRole, Permission[]> = {
  owner: [
    "pos.sell",
    "medicines.manage",
    "inventory.manage",
    "purchases.manage",
    "suppliers.manage",
    "customers.manage",
    "expenses.manage",
    "reports.view",
    "reports.viewAll",
    "staff.manage",
    "settings.manage",
    "subscription.manage",
  ],
  manager: [
    "pos.sell",
    "medicines.manage",
    "inventory.manage",
    "purchases.manage",
    "suppliers.manage",
    "customers.manage",
    "expenses.manage",
    "reports.view",
  ],
  staff: ["pos.sell"],
};

export function canPerform(role: AppRole | null | undefined, permission: Permission): boolean {
  if (!role) return false;
  return ROLE_PERMISSIONS[role].includes(permission);
}

/** Owner-only areas (Settings, staff management, subscription). */
export function isOwnerOnly(permission: Permission): boolean {
  return (
    permission === "staff.manage" ||
    permission === "settings.manage" ||
    permission === "subscription.manage" ||
    permission === "reports.viewAll"
  );
}

export interface MembershipLike {
  organization_id: string;
  role: AppRole;
  status: string;
}

/**
 * Resolve the user's membership for one organization from the membership
 * list the server loaded for that authenticated user. The list — not a
 * browser-sent organization_id — is the authority.
 */
export function findMembership(
  memberships: MembershipLike[],
  organizationId: string,
): MembershipLike | null {
  return (
    memberships.find(
      (m) => m.organization_id === organizationId && m.status === "active",
    ) ?? null
  );
}

/**
 * The user's single active membership for the MVP onboarding flow
 * (one default pharmacy per user at onboarding; multi-organization
 * switching is a later phase). Returns null when the user belongs to
 * no pharmacy yet.
 */
export function getActiveMembership(
  memberships: MembershipLike[],
): MembershipLike | null {
  const active = memberships.filter((m) => m.status === "active");
  return active[0] ?? null;
}

/**
 * Idempotency guard for membership creation: a user must never get a
 * second membership in the same organization. The database enforces
 * this with UNIQUE(organization_id, user_id); this helper lets server
 * code detect the duplicate BEFORE attempting the insert so it can
 * return a friendly message instead of a constraint error.
 */
export function hasMembership(
  memberships: MembershipLike[],
  organizationId: string,
): boolean {
  return memberships.some(
    (m) => m.organization_id === organizationId && m.status === "active",
  );
}

/**
 * Pure branch-ownership check: a branch belongs to an organization only
 * when its organization_id matches. Server code loads the branch from
 * the database and runs this check — it never trusts a branch_id sent
 * by the browser on its own.
 */
export function branchBelongsToOrganization(
  branchOrganizationId: string,
  organizationId: string,
): boolean {
  return branchOrganizationId === organizationId;
}

export type { MembershipRow };
