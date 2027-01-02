"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import {
  AuthError,
  requireMembership,
} from "@/lib/server/membership";
import { canPerformForOrg } from "@/lib/server/module-access";
import { requireUsableSubscription } from "@/lib/server/subscriptions";
import { fail, type ActionError } from "@/lib/server/error-mapping";
import { medicineDisplayName } from "@/lib/search";
import {
  bringAgainKey,
  cleanBringAgainName,
  dedupeBringAgain,
  isMissingBringAgainTable,
  sortBringAgain,
  type BringAgainItem,
} from "@/lib/bring-again";
import type { BringAgainItemRow } from "@/lib/supabase/database.types";

/**
 * "Bring again / আবার আনতে হবে" server actions (owner request
 * 2027-01-01, migration 0056).
 *
 * Access mirrors the RLS policies exactly:
 * - add: pos.sell OR purchases.manage — counter staff can add a
 *   finished medicine with one tap, purchases staff can add too.
 * - manage (tick Brought, qty note, remove): purchases.manage only —
 *   the list is worked from Purchases → Restock planner.
 * The organization always comes from the authenticated membership,
 * never from the browser, and the Owner's module switches plus the
 * subscription lock are enforced here and again in RLS.
 *
 * Until migration 0056 is applied the table does not exist: the list
 * reads as empty and writes return a friendly coded failure, so POS
 * and Restock keep working in the deploy window either way.
 */

export type BringAgainActionResult =
  | { ok: true; alreadyAdded?: boolean; item?: BringAgainItem }
  | ActionError;

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function mapRow(row: BringAgainItemRow): BringAgainItem {
  return {
    id: row.id,
    medicineId: row.medicine_id,
    medicineName: row.medicine_name,
    note: row.note,
    qtyNote: row.qty_note,
    status: row.status,
    createdAt: row.created_at,
    broughtAt: row.brought_at,
  };
}

/**
 * Resolve membership + module access. "add" accepts either module,
 * "manage" needs purchases.manage. Throws AuthError like
 * requirePermission; callers turn it into a coded failure.
 */
async function requireBringAgainAccess(mode: "add" | "manage") {
  const ctx = await requireMembership();
  const role = ctx.membership.role;
  const canPurchases = await canPerformForOrg(
    ctx.organization.id,
    role,
    "purchases.manage",
  );
  const allowed =
    mode === "manage"
      ? canPurchases
      : canPurchases ||
        (await canPerformForOrg(ctx.organization.id, role, "pos.sell"));
  if (!allowed) {
    throw new AuthError(
      "forbidden",
      "Your role does not allow this. Ask the pharmacy owner.",
      "forbidden",
    );
  }
  return ctx;
}

async function codedFailure(error: unknown): Promise<BringAgainActionResult> {
  if (error instanceof AuthError) return fail(error.errorCode);
  return fail("saveFailed");
}

/**
 * Pending items for the Restock planner, longest-waiting first.
 * Empty (never a throw) when the table is missing pre-migration or
 * the read fails — this section must not break the planner page.
 * Auth/membership failures still throw, like the other page reads.
 */
export async function listBringAgain(): Promise<BringAgainItem[]> {
  const ctx = await requireBringAgainAccess("add");
  if (!isSupabaseConfigured()) return [];
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("bring_again_items")
    .select("*")
    .eq("organization_id", ctx.organization.id)
    .eq("status", "pending")
    .order("created_at", { ascending: true });
  if (error) {
    if (!isMissingBringAgainTable(error)) {
      console.error("listBringAgain failed", error.code ?? error.message);
    }
    return [];
  }
  return sortBringAgain(dedupeBringAgain((data ?? []).map(mapRow)));
}

/**
 * Add one item. With a medicineId the medicine must belong to this
 * pharmacy and the name snapshot is taken from the medicine row;
 * without one, the typed name is stored as-is (POS search found
 * nothing). Adding something already pending is a success with
 * alreadyAdded: true — a double tap at the counter is not an error.
 */
export async function addBringAgain(input: {
  medicineId?: string | null;
  medicineName: string;
  note?: string | null;
  qtyNote?: number | null;
}): Promise<BringAgainActionResult> {
  if (!isSupabaseConfigured()) return fail("notConfigured");
  try {
    const ctx = await requireBringAgainAccess("add");
    await requireUsableSubscription();

    const medicineId = input.medicineId?.trim() || null;
    if (medicineId !== null && !UUID_RE.test(medicineId)) {
      return fail("invalidInput");
    }
    const qtyNote = input.qtyNote ?? null;
    if (
      qtyNote !== null &&
      (!Number.isInteger(qtyNote) || qtyNote <= 0 || qtyNote > 100000)
    ) {
      return fail("invalidInput");
    }
    const note = input.note?.trim().slice(0, 500) || null;

    const supabase = await createClient();
    let medicineName = cleanBringAgainName(input.medicineName);
    if (medicineId !== null) {
      const { data: medicine, error: medicineError } = await supabase
        .from("medicines")
        .select("id, brand_name, strength")
        .eq("id", medicineId)
        .eq("organization_id", ctx.organization.id)
        .maybeSingle();
      if (medicineError || !medicine) return fail("medicineNotFound");
      medicineName =
        cleanBringAgainName(
          medicineDisplayName(medicine.brand_name, medicine.strength),
        ) ?? medicineName;
    }
    if (medicineName === null) return fail("invalidInput");

    // Already pending? (The partial unique index covers linked
    // medicines; typed names are matched by normalised name here.)
    const { data: pending, error: pendingError } = await supabase
      .from("bring_again_items")
      .select("*")
      .eq("organization_id", ctx.organization.id)
      .eq("status", "pending");
    if (pendingError) {
      if (isMissingBringAgainTable(pendingError)) return fail("saveFailed");
      return fail("saveFailed");
    }
    const key = bringAgainKey({ medicineId, medicineName });
    const existing = (pending ?? [])
      .map(mapRow)
      .find((item) => bringAgainKey(item) === key);
    if (existing) return { ok: true, alreadyAdded: true, item: existing };

    const { data, error } = await supabase
      .from("bring_again_items")
      .insert({
        organization_id: ctx.organization.id,
        medicine_id: medicineId,
        medicine_name: medicineName,
        note,
        qty_note: qtyNote,
        created_by: ctx.user.id,
      })
      .select("*")
      .single();
    if (error) {
      // Lost a race with another tap: the unique index caught it.
      if (error.code === "23505") return { ok: true, alreadyAdded: true };
      return fail("saveFailed");
    }
    revalidatePath("/purchases/restock");
    revalidatePath("/pos/bring-again");
    return { ok: true, item: mapRow(data) };
  } catch (error) {
    return codedFailure(error);
  }
}

/** Tick an item Brought. It stays as history; it leaves the list. */
export async function markBroughtBringAgain(
  id: string,
): Promise<BringAgainActionResult> {
  if (!isSupabaseConfigured()) return fail("notConfigured");
  try {
    const ctx = await requireBringAgainAccess("manage");
    await requireUsableSubscription();
    if (!UUID_RE.test(id)) return fail("invalidInput");
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("bring_again_items")
      .update({ status: "brought", brought_at: new Date().toISOString() })
      .eq("id", id)
      .eq("organization_id", ctx.organization.id)
      .eq("status", "pending")
      .select("*")
      .maybeSingle();
    if (error) return fail("saveFailed");
    if (!data) return fail("notFound");
    revalidatePath("/purchases/restock");
    revalidatePath("/pos/bring-again");
    return { ok: true, item: mapRow(data) };
  } catch (error) {
    return codedFailure(error);
  }
}

/** Remove an item from the list (mistake / no longer needed). */
export async function removeBringAgain(
  id: string,
): Promise<BringAgainActionResult> {
  if (!isSupabaseConfigured()) return fail("notConfigured");
  try {
    const ctx = await requireBringAgainAccess("manage");
    await requireUsableSubscription();
    if (!UUID_RE.test(id)) return fail("invalidInput");
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("bring_again_items")
      .delete()
      .eq("id", id)
      .eq("organization_id", ctx.organization.id)
      .select("id")
      .maybeSingle();
    if (error) return fail("saveFailed");
    if (!data) return fail("notFound");
    revalidatePath("/purchases/restock");
    revalidatePath("/pos/bring-again");
    return { ok: true };
  } catch (error) {
    return codedFailure(error);
  }
}

/** Set or clear the optional "how many to bring" note. */
export async function updateBringAgainQty(
  id: string,
  qtyNote: number | null,
): Promise<BringAgainActionResult> {
  if (!isSupabaseConfigured()) return fail("notConfigured");
  try {
    const ctx = await requireBringAgainAccess("manage");
    await requireUsableSubscription();
    if (!UUID_RE.test(id)) return fail("invalidInput");
    if (
      qtyNote !== null &&
      (!Number.isInteger(qtyNote) || qtyNote <= 0 || qtyNote > 100000)
    ) {
      return fail("invalidInput");
    }
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("bring_again_items")
      .update({ qty_note: qtyNote })
      .eq("id", id)
      .eq("organization_id", ctx.organization.id)
      .eq("status", "pending")
      .select("*")
      .maybeSingle();
    if (error) return fail("saveFailed");
    if (!data) return fail("notFound");
    revalidatePath("/purchases/restock");
    revalidatePath("/pos/bring-again");
    return { ok: true, item: mapRow(data) };
  } catch (error) {
    return codedFailure(error);
  }
}
