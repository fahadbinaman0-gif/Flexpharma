"use server";

import { revalidatePath } from "next/cache";
import { fail, mapDbError } from "@/lib/server/error-mapping";
import { createClient } from "@/lib/supabase/server";
import {
  AuthError,
  getCurrentUser,
  requireMembership,
  requirePermission,
} from "@/lib/server/membership";
import type { ActionResult } from "@/lib/server/auth-actions";
import {
  accountProfileSchema,
  invoiceSettingsSchema,
  pharmacyProfileSchema,
} from "@/lib/validation/settings";

/**
 * Settings actions — server only. Both are Owner-only through the
 * Settings page (settings.manage); the profile update is additionally
 * gated by the organizations_update_owner RLS policy (migration
 * 0001), and the account update by profiles_update_own. No subscription
 * guard here: changing the pharmacy's own name or the owner's personal
 * details must never be blocked by a billing state. No delete: an
 * organization is closed (status), never deleted.
 */

/**
 * The pharmacy logo arrives as a File in the form data (it is not
 * part of the zod schema). It is validated here (JPG/PNG/WebP, max
 * 2 MB) and uploaded to the public "avatars" bucket (migration
 * 0033) at <user-id>/avatar.<ext> — one file per user, replaced on
 * re-upload — and only its public URL is stored on the owner's
 * profiles row, so the top bar shows it. The upload runs first: if
 * it fails, nothing is saved, so a photo problem never leaves the
 * text fields half-saved.
 */
const AVATAR_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};
const AVATAR_MAX_BYTES = 2 * 1024 * 1024;

export async function updatePharmacyProfileAction(
  formData: FormData,
): Promise<ActionResult> {
  try {
    await requirePermission("settings.manage");
    const { organization } = await requireMembership();
    const user = await getCurrentUser();
    if (!user) return fail("signedInRequired");
    const parsed = pharmacyProfileSchema.safeParse({
      pharmacyName: formData.get("pharmacyName"),
      phone: formData.get("phone"),
      address: formData.get("address"),
      drugLicense: formData.get("drugLicense") ?? undefined,
      proprietor: formData.get("proprietor") ?? undefined,
      email: formData.get("email") ?? undefined,
      openingHours: formData.get("openingHours") ?? undefined,
    });
    if (!parsed.success) {
      return fail("checkForm");
    }
    const supabase = await createClient();
    let avatarUrl: string | undefined;
    const avatar = formData.get("avatar");
    if (avatar instanceof File && avatar.size > 0) {
      const ext = AVATAR_TYPES[avatar.type];
      if (!ext) {
        return fail("photoTypeInvalid");
      }
      if (avatar.size > AVATAR_MAX_BYTES) {
        return fail("photoTooLarge2Mb");
      }
      const path = `${user.id}/avatar.${ext}`;
      const { error: uploadError } = await supabase.storage
        .from("avatars")
        .upload(path, avatar, { upsert: true, contentType: avatar.type });
      if (uploadError) {
        return fail(mapDbError(uploadError, "photoUploadFailed"));
      }
      avatarUrl = supabase.storage.from("avatars").getPublicUrl(path).data
        .publicUrl;
    }
    const { data: orgRows, error } = await supabase
      .from("organizations")
      .update({
        name: parsed.data.pharmacyName,
        phone: parsed.data.phone,
        address: parsed.data.address,
        drug_license_no: parsed.data.drugLicense || null,
        proprietor_name: parsed.data.proprietor || null,
        email: parsed.data.email || null,
        opening_hours: parsed.data.openingHours || null,
      })
      .eq("id", organization.id)
      .select("id");
    if (error || !orgRows || orgRows.length === 0) {
      return fail(mapDbError(error, "pharmacyProfileSaveFailed"));
    }
    if (avatarUrl) {
      const { data: avatarRows, error: avatarError } = await supabase
        .from("profiles")
        .update({ avatar_url: avatarUrl })
        .eq("id", user.id)
        .select("id");
      if (avatarError || !avatarRows || avatarRows.length === 0) {
        return fail(mapDbError(avatarError, "logoSaveFailed"));
      }
    }
    revalidatePath("/settings/profile");
    revalidatePath("/settings");
    return { ok: true };
  } catch (error) {
    return fail(
      error instanceof AuthError
        ? error.errorCode
        : "pharmacyProfileSaveFailed",
    );
  }
}

/**
 * Invoice settings — the Owner chooses which lines appear on the
 * invoice, on screen and on the PDF. Stored as one JSONB column on
 * the organization; the invoice reads it through
 * resolveInvoiceSettings, so a missing or partial value falls back
 * to the defaults. No subscription guard: the pharmacy's own
 * invoice layout must never be blocked by a billing state.
 */
export async function updateInvoiceSettingsAction(
  formData: FormData,
): Promise<ActionResult> {
  try {
    await requirePermission("settings.manage");
    const { organization } = await requireMembership();
    const parsed = invoiceSettingsSchema.safeParse({
      show_address: formData.get("show_address") === "on",
      show_branch: formData.get("show_branch") === "on",
      show_phone: formData.get("show_phone") === "on",
      show_drug_license: formData.get("show_drug_license") === "on",
      show_proprietor: formData.get("show_proprietor") === "on",
      show_email: formData.get("show_email") === "on",
      show_qr: formData.get("show_qr") === "on",
    });
    if (!parsed.success) {
      return fail("invoiceSettingsSaveFailed");
    }
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("organizations")
      .update({ invoice_settings: parsed.data })
      .eq("id", organization.id)
      .select("id");
    if (error || !data || data.length === 0) {
      return fail(mapDbError(error, "invoiceSettingsSaveFailed"));
    }
    revalidatePath("/settings/invoice");
    revalidatePath("/settings");
    return { ok: true };
  } catch (error) {
    return fail(
      error instanceof AuthError
        ? error.errorCode
        : "invoiceSettingsSaveFailed",
    );
  }
}

/**
 * My account — the signed-in user saves their own personal details.
 * The profiles row is the stored source of truth; the auth display
 * name (user_metadata.full_name, read by getCurrentUser) is synced
 * in the same call, because the old name-only action wrote the row
 * but never the metadata, so a saved name never showed up again.
 * (The profile photo used to upload here too; it moved to the
 * Pharmacy Profile page as the pharmacy logo, user 2026-12-09.)
 */
export async function updateMyAccountAction(
  formData: FormData,
): Promise<ActionResult> {
  try {
    await requirePermission("settings.manage");
    const user = await getCurrentUser();
    if (!user) return fail("signedInRequired");
    const parsed = accountProfileSchema.safeParse({
      fullName: formData.get("fullName"),
      phone: formData.get("phone"),
      dateOfBirth: formData.get("dateOfBirth"),
      gender: formData.get("gender"),
      address: formData.get("address"),
    });
    if (!parsed.success) {
      return fail("checkForm");
    }
    const supabase = await createClient();
    const { data: profileRows, error } = await supabase
      .from("profiles")
      .update({
        full_name: parsed.data.fullName,
        phone: parsed.data.phone,
        date_of_birth: parsed.data.dateOfBirth,
        gender: parsed.data.gender,
        address: parsed.data.address,
      })
      .eq("id", user.id)
      .select("id");
    if (error || !profileRows || profileRows.length === 0) {
      return fail(mapDbError(error, "profileSaveFailed"));
    }
    const { error: metaError } = await supabase.auth.updateUser({
      data: { full_name: parsed.data.fullName },
    });
    if (metaError) {
      return fail("profileSaveFailed");
    }
    revalidatePath("/settings/account");
    revalidatePath("/settings");
    return { ok: true };
  } catch (error) {
    return fail(
      error instanceof AuthError ? error.errorCode : "profileSaveFailed",
    );
  }
}
