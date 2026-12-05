"use server";

import { revalidatePath } from "next/cache";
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

function notConfigured(): ActionResult {
  return {
    ok: false,
    error:
      "Supabase is not configured. Ask the administrator to set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.",
  };
}

/** Returns an error message when the plan's branch limit is reached. */
async function checkBranchLimit(): Promise<string | null> {
  const plan = await getMyPlan();
  const limits = PLANS[plan];
  if (limits.maxBranches === null) return null;
  const branches = await listBranches();
  if (branches.length >= limits.maxBranches) {
    return `Your plan allows up to ${limits.maxBranches} ${limits.maxBranches === 1 ? "branch" : "branches"}. Upgrade your plan to add more.`;
  }
  return null;
}

export async function createBranchAction(
  formData: FormData,
): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return notConfigured();
  const ctx = await requirePermission("inventory.manage");
  const parsed = branchSchema.safeParse({
    name: formData.get("name"),
    address: formData.get("address"),
    phone: formData.get("phone"),
  });
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid branch" };
  }
  const limitError = await checkBranchLimit();
  // upgradeLink: the form renders "Upgrade your plan" in this
  // message as a link to the subscription page (user, 2026-12-04).
  if (limitError) return { ok: false, error: limitError, upgradeLink: true };
  const supabase = await createClient();
  const { error } = await supabase.from("branches").insert({
    organization_id: ctx.organization.id,
    name: parsed.data.name,
    address: parsed.data.address,
    phone: parsed.data.phone,
    is_default: false,
  });
  if (error) {
    return { ok: false, error: "Could not save the branch. Try again." };
  }
  revalidatePath("/branches");
  redirectWithToast("/branches");
}

export async function setDefaultBranchAction(
  branchId: string,
): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return notConfigured();
  await requirePermission("inventory.manage");
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_default_branch", {
    p_branch_id: branchId,
  });
  if (error) {
    return { ok: false, error: "Could not change the default branch. Try again." };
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
