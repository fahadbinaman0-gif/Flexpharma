"use server";

import { revalidatePath } from "next/cache";
import { fail, mapDbError } from "@/lib/server/error-mapping";
import { requireUsableSubscription } from "@/lib/server/subscriptions";
import { redirectWithToast } from "@/lib/server/redirect-with-toast";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import {
  requirePermission,
} from "@/lib/server/membership";
import { listBranches } from "@/lib/server/inventory";
import { getMyPlan } from "@/lib/server/plan-limits";
import { PLANS } from "@/lib/subscriptions/plans";
import { branchSchema } from "@/lib/validation/branches";
import type { ActionResult } from "@/lib/server/auth-actions";

/**
 * Branch actions (Phase 12) — Owner + Manager ("inventory.manage").
 *
 * The branch count limit comes from the pharmacy's own plan (Starter 1,
 * Standard 1, Professional 3, Business unlimited) — never from the
 * browser. A new branch is never the default; the default changes only
 * through setDefaultBranchAction, which calls the set_default_branch
 * RPC so the old default is cleared in the same transaction.
 *
 * NOTE: in this Next.js version a <form action={...}> prop must be a
 * direct Server Action reference returning void (or a .bind() of one).
 * Inline wrappers are NOT recognised as Server Actions and the whole
 * page 500s at request time. The real actions below return ActionResult
 * and are called from the client form; the thin void wrappers at the
 * bottom exist only for row buttons in server-rendered pages.
 */

async function notConfigured(): Promise<ActionResult> {
  return fail("notConfigured");
}

/** The plan's branch limit when it is reached, else null. */
async function checkBranchLimit(): Promise<number | null> {
  const plan = await getMyPlan();
  const limits = PLANS[plan];
  if (limits.maxBranches === null) return null;
  const branches = await listBranches();
  return branches.length >= limits.maxBranches ? limits.maxBranches : null;
}

export async function createBranchAction(
  formData: FormData,
): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return notConfigured();
  const ctx = await requirePermission("inventory.manage");
  await requireUsableSubscription();
  const parsed = branchSchema.safeParse({
    name: formData.get("name"),
    address: formData.get("address"),
    phone: formData.get("phone"),
  });
  if (!parsed.success) {
    return fail("checkForm");
  }
  const limit = await checkBranchLimit();
  // upgradeLink: the form renders "Upgrade your plan" in this
  // message as a link to the subscription page (user, 2026-12-04).
  if (limit !== null) {
    return fail("planLimitBranches", {
      params: { max: limit },
      upgradeLink: true,
    });
  }
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("branches")
    .insert({
      organization_id: ctx.organization.id,
      name: parsed.data.name,
      address: parsed.data.address,
      phone: parsed.data.phone,
      is_default: false,
    })
    .select("id");
  if (error || !data || data.length === 0) {
    return fail(mapDbError(error, "branchSaveFailed"));
  }
  revalidatePath("/branches");
  redirectWithToast("/branches");
}

export async function setDefaultBranchAction(
  branchId: string,
): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return notConfigured();
  await requirePermission("inventory.manage");
  await requireUsableSubscription();
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_default_branch", {
    p_branch_id: branchId,
  });
  if (error) {
    return fail(mapDbError(error, "branchDefaultFailed"));
  }
  revalidatePath("/branches");
  return { ok: true };
}

/** Void wrapper for the set-default row button (see the note above). */
export async function setDefaultBranchFormAction(
  branchId: string,
): Promise<void> {
  await setDefaultBranchAction(branchId);
}
