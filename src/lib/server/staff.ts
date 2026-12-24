import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/lib/server/membership";
import { getMyPlan } from "@/lib/server/plan-limits";
import { PLANS, limitReached } from "@/lib/subscriptions/plans";
import type {
  AppRole,
  MembershipStatus,
} from "@/lib/supabase/database.types";

/**
 * Staff list + user-limit checks (Phase 11, server only).
 *
 * Emails live in auth.users, which is not readable through RLS, so the
 * list comes from the list_org_members RPC (Owner-gated inside). The
 * page and every action below require "staff.manage" (Owner only).
 */

export type StaffMember = {
  membershipId: string;
  userId: string;
  email: string;
  fullName: string | null;
  role: AppRole;
  status: MembershipStatus;
  createdAt: string;
};

/** Owner-only staff list for the pharmacy, oldest member first. */
export async function listStaff(): Promise<StaffMember[]> {
  const ctx = await requirePermission("staff.manage");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("list_org_members", {
    p_organization_id: ctx.organization.id,
  });
  if (error || !data) return [];
  return (data as unknown as Array<{
    membership_id: string;
    user_id: string;
    email: string;
    full_name: string | null;
    role: AppRole;
    status: MembershipStatus;
    created_at: string;
  }>).map((row) => ({
    membershipId: row.membership_id,
    userId: row.user_id,
    email: row.email,
    fullName: row.full_name,
    role: row.role,
    status: row.status,
    createdAt: row.created_at,
  }));
}

/**
 * Returns the plan-limit error when the pharmacy already has as many
 * users as its plan allows (active + invited count), otherwise null.
 * This is the friendly pre-check for the staff form — the
 * add_staff_member RPC enforces the same limit atomically, so a race
 * between two adds cannot overshoot it.
 */
export async function checkUserLimit(): Promise<string | null> {
  const plan = await getMyPlan();
  const limits = PLANS[plan];
  if (limits.maxUsers === null) return null;
  const members = await listStaff();
  const count = members.filter(
    (m) => m.status === "active" || m.status === "invited",
  ).length;
  if (!limitReached(count, limits.maxUsers)) return null;
  return (
    `Your ${limits.name} plan allows up to ${limits.maxUsers} staff accounts. ` +
    `Upgrade your plan to add more.`
  );
}
