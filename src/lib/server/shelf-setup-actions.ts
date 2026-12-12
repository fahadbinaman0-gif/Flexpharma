"use server";

import { revalidatePath } from "next/cache";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import {
  dismissWelcomeSetup,
  submitShelf,
  type SubmitShelfResult,
} from "@/lib/server/shelf-setup";

/**
 * Welcome setup actions. Both re-check the gate on the server
 * (medicines.manage + inventory.manage + Owner/Manager); errors
 * are codes the client translates (EN/BN), never raw database
 * messages.
 */

export async function dismissWelcomeSetupAction(): Promise<{
  ok: boolean;
  persisted: boolean;
}> {
  if (!isSupabaseConfigured()) return { ok: false, persisted: false };
  const result = await dismissWelcomeSetup();
  if (result.ok) revalidatePath("/dashboard");
  return result;
}

export async function submitShelfAction(
  shelfId: string,
  selections: Array<{
    itemId: string;
    ticked: boolean;
    quantity: string;
    sellingPrice: string;
    purchasePrice: string;
    expiryDate: string;
  }>,
): Promise<SubmitShelfResult> {
  if (!isSupabaseConfigured()) {
    return { ok: false, errorCode: "saveFailed" };
  }
  const result = await submitShelf(shelfId, selections);
  if (result.ok) {
    revalidatePath("/medicines");
    revalidatePath("/inventory");
    revalidatePath("/pos");
    revalidatePath("/dashboard");
    revalidatePath("/setup");
    revalidatePath(`/setup/${shelfId}`);
  }
  return result;
}
