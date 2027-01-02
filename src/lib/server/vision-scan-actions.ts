"use server";

import {
  classifyVisionHttpError,
  identificationFromGeminiBody,
  mergeVisionRecount,
  needsVisionRecount,
  VISION_DAILY_CAP,
  VISION_PRIMARY_MODEL,
  VISION_PROMPT,
  VISION_RECOUNT_DAILY_CAP,
  VISION_RECOUNT_MODEL,
  type VisionErrorCode,
  type VisionIdentification,
} from "@/lib/vision-scan";
import { AuthError, requirePermission } from "@/lib/server/membership";
import { requireUsableSubscription } from "@/lib/server/subscriptions";

/**
 * Medicine vision scan (owner 2027-01-01): the counter
 * photographs the strip itself; Gemini reads brand/strength
 * and counts remaining pockets. The photo is sent to Google
 * for this one identification and never stored by Flexpharma.
 * Key lives only in the server env (GEMINI_API_KEY, set in
 * Vercel by the owner — never in chat or the browser).
 * Result is a suggestion: the POS confirm card decides.
 */

// Best-effort per-pharmacy daily cap (in-memory; resets on
// deploy/cold start). The real quota guard is Google's free
// tier; this stops one counter burning it in a loop.
const dayCounts = new Map<string, { day: string; count: number }>();
const recountDayCounts = new Map<string, { day: string; count: number }>();

function takeSlot(
  counts: Map<string, { day: string; count: number }>,
  orgId: string,
  cap: number,
): boolean {
  const day = new Date().toISOString().slice(0, 10);
  const rec = counts.get(orgId);
  if (!rec || rec.day !== day) {
    counts.set(orgId, { day, count: 1 });
    return true;
  }
  if (rec.count >= cap) return false;
  rec.count += 1;
  return true;
}

async function callGeminiVision(
  key: string,
  model: string,
  mimeType: string,
  base64: string,
): Promise<
  | { ok: true; identification: VisionIdentification }
  | { ok: false; status: number }
> {
  let response: Response;
  try {
    response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { text: VISION_PROMPT },
                { inline_data: { mime_type: mimeType, data: base64 } },
              ],
            },
          ],
          generationConfig: {
            responseMimeType: "application/json",
            temperature: 0,
            // Low thinking: default thinking took 28-46s in tests;
            // low took ~3-9s on Flash and keeps Lite fast.
            thinkingConfig: { thinkingLevel: "low" },
          },
        }),
        signal: AbortSignal.timeout(30_000),
      },
    );
  } catch {
    return { ok: false, status: 0 };
  }
  if (!response.ok) {
    const err = (await response.json().catch(() => null)) as { error?: { message?: string; status?: string } } | null;
    console.error("vision-scan gemini error", response.status, err?.error?.status, err?.error?.message?.slice(0, 200));
    return { ok: false, status: response.status };
  }
  const identification = identificationFromGeminiBody(
    await response.json().catch(() => null),
  );
  if (!identification) return { ok: false, status: -1 };
  return { ok: true, identification };
}

export type VisionScanResult =
  | { ok: true; identification: VisionIdentification }
  | { ok: false; code: VisionErrorCode | "forbidden" };

export async function identifyMedicinePhotoAction(
  formData: FormData,
): Promise<VisionScanResult> {
  let orgId: string;
  try {
    const ctx = await requirePermission("pos.sell");
    await requireUsableSubscription();
    orgId = ctx.organization.id;
  } catch (error) {
    if (error instanceof AuthError) return { ok: false, code: "forbidden" };
    return { ok: false, code: "failed" };
  }

  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) return { ok: false, code: "not_configured" };
  if (!takeSlot(dayCounts, orgId, VISION_DAILY_CAP)) {
    return { ok: false, code: "daily_cap" };
  }

  const image = formData.get("image");
  if (!(image instanceof File) || image.size === 0 || image.size > 4_000_000) {
    return { ok: false, code: "unreadable" };
  }
  const base64 = Buffer.from(await image.arrayBuffer()).toString("base64");
  const mimeType = image.type || "image/jpeg";
  const model = process.env.GEMINI_VISION_MODEL || VISION_PRIMARY_MODEL;

  const primary = await callGeminiVision(key, model, mimeType, base64);
  if (!primary.ok) {
    return {
      ok: false,
      code:
        primary.status > 0
          ? classifyVisionHttpError(primary.status)
          : primary.status === -1
            ? "unreadable"
            : "failed",
    };
  }
  let identification = primary.identification;
  if (!identification.brand) return { ok: false, code: "unreadable" };

  // Suspicious count (qty 0 / uncertain / low confidence):
  // recount once with the stronger Flash model, capped well
  // under its ~20/day free quota. Any recount failure keeps
  // the primary result — the confirm card qty is editable.
  if (
    needsVisionRecount(identification) &&
    takeSlot(recountDayCounts, orgId, VISION_RECOUNT_DAILY_CAP)
  ) {
    const recountModel =
      process.env.GEMINI_VISION_RECOUNT_MODEL || VISION_RECOUNT_MODEL;
    const recount = await callGeminiVision(
      key,
      recountModel,
      mimeType,
      base64,
    );
    if (recount.ok) {
      identification = mergeVisionRecount(identification, recount.identification);
    }
  }
  return { ok: true, identification };
}
