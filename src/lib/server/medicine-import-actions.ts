"use server";

import { revalidatePath } from "next/cache";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import {
  commitMedicineImport,
  prepareMedicineImport,
} from "@/lib/server/medicine-import";
import type {
  ImportErrorCode,
  MedicineImportPreview,
  MedicineImportResult,
} from "@/lib/medicine-import";

/**
 * Excel / CSV medicine import actions. Both actions receive the file
 * itself (plus the chosen column mapping) and re-parse + re-classify
 * on the server — preview writes nothing, and commit never trusts
 * rows the browser sends back. Errors are codes the client translates
 * (EN/BN), never raw database messages.
 */

export type PreviewMedicineImportResult =
  | { ok: true; preview: MedicineImportPreview }
  | { ok: false; errorCode: ImportErrorCode };

export type CommitMedicineImportResult =
  | { ok: true; result: MedicineImportResult }
  | {
      ok: false;
      errorCode: ImportErrorCode;
      preview?: MedicineImportPreview;
    };

export async function previewMedicineImportAction(
  formData: FormData,
): Promise<PreviewMedicineImportResult> {
  if (!isSupabaseConfigured()) {
    return { ok: false, errorCode: "importFailed" };
  }
  const prepared = await prepareMedicineImport(formData, {
    forCommit: false,
  });
  if (!prepared.ok) return prepared;
  return { ok: true, preview: prepared.prepared.preview };
}

export async function commitMedicineImportAction(
  formData: FormData,
): Promise<CommitMedicineImportResult> {
  if (!isSupabaseConfigured()) {
    return { ok: false, errorCode: "importFailed" };
  }
  const prepared = await prepareMedicineImport(formData, { forCommit: true });
  if (!prepared.ok) return prepared;
  const committed = await commitMedicineImport(prepared.prepared);
  if (!committed.ok) return committed;
  revalidatePath("/medicines");
  revalidatePath("/inventory");
  revalidatePath("/pos");
  revalidatePath("/dashboard");
  return committed;
}
