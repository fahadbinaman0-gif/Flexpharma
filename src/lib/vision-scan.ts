/**
 * POS medicine vision scan (owner 2027-01-01): camera photo of
 * the medicine itself (foil/back side of a cut strip, as he
 * sells it) -> AI reads brand/strength and counts remaining
 * unopened pockets. Owner 2027-01-01 evening: a scanned
 * medicine that is in the pharmacy database should add to
 * the cart automatically — but only on a high-confidence
 * EXACT stocked match (decideVisionAutoAdd below). Anything
 * less still gets the confirm card, because counting foil
 * pockets and OCR can be wrong and a wrong medicine in the
 * cart is worse than one extra tap. Pure logic here; the
 * server action calls Gemini, the dialog wires camera+cart.
 */

export type VisionIdentification = {
  brand: string | null;
  strength: string | null;
  generic: string | null;
  company: string | null;
  form: string | null;
  pocketsTotalVisible: number | null;
  pocketsEmptyOrTorn: number | null;
  pocketsUncertain: number | null;
  qtyRemaining: number | null;
  confidence: number;
  countConfidence: number;
  reasoning: string | null;
};

export type VisionErrorCode =
  | "not_configured"
  | "quota"
  | "daily_cap"
  | "unreadable"
  | "failed";

export const VISION_DAILY_CAP = 400;
/** Stronger recount model free quota is ~20/day; stay under it. */
export const VISION_RECOUNT_DAILY_CAP = 15;
export const VISION_PRIMARY_MODEL = "gemini-3.5-flash-lite";
export const VISION_RECOUNT_MODEL = "gemini-3.8-flash";

function numOrNull(v: unknown): number | null {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}
function strOrNull(v: unknown): string | null {
  return typeof v === "string" && v.trim() ? v.trim() : null;
}
function clamp01(v: unknown): number {
  const n = numOrNull(v);
  return n === null ? 0 : Math.min(1, Math.max(0, n));
}

/** Parse the model's JSON text (tolerates code fences). */
export function parseVisionIdentification(
  text: string,
): VisionIdentification | null {
  const cleaned = text.replace(/```(?:json)?/gi, "").trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(cleaned.slice(start, end + 1)) as Record<
      string,
      unknown
    >;
  } catch {
    return null;
  }
  const qty = numOrNull(raw.qty_remaining ?? raw.qtyRemaining);
  return {
    brand: strOrNull(raw.brand),
    strength: strOrNull(raw.strength),
    generic: strOrNull(raw.generic),
    company: strOrNull(raw.company),
    form: strOrNull(raw.form),
    pocketsTotalVisible: numOrNull(
      raw.pockets_total_visible ?? raw.pocketsTotalVisible,
    ),
    pocketsEmptyOrTorn: numOrNull(
      raw.pockets_empty_or_torn ?? raw.pocketsEmptyOrTorn,
    ),
    pocketsUncertain: numOrNull(
      raw.pockets_uncertain ?? raw.pocketsUncertain,
    ),
    qtyRemaining:
      qty === null ? null : Math.max(0, Math.min(200, Math.round(qty))),
    confidence: clamp01(raw.confidence),
    countConfidence: clamp01(raw.count_confidence ?? raw.countConfidence),
    reasoning: strOrNull(raw.reasoning),
  };
}

/** Extract identification from a Gemini generateContent body. */
export function identificationFromGeminiBody(
  body: unknown,
): VisionIdentification | null {
  const text = (
    body as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    }
  )?.candidates?.[0]?.content?.parts?.[0]?.text;
  return typeof text === "string" ? parseVisionIdentification(text) : null;
}

export function classifyVisionHttpError(status: number): VisionErrorCode {
  if (status === 429) return "quota";
  if (status === 400 || status === 403) return "not_configured";
  return "failed";
}

const norm = (s: string | null | undefined) =>
  (s ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
const strengthNum = (s: string | null | undefined) => {
  const m = (s ?? "").replace(/,/g, "").match(/\d+(?:\.\d+)?/);
  return m ? m[0] : "";
};
const strengthUnit = (s: string | null | undefined) => {
  const m = (s ?? "")
    .toLowerCase()
    .replace(/,/g, "")
    .match(/\d+(?:\.\d+)?\s*([a-z%µ]+)/);
  return m ? m[1].replace("µg", "mcg").replace("ug", "mcg") : "";
};
/** Same number and (when both sides state one) same unit. */
export function strengthExactlyMatches(
  read: string | null | undefined,
  stocked: string | null | undefined,
): boolean {
  const a = strengthNum(read);
  const b = strengthNum(stocked);
  if (!a || !b || Number(a) !== Number(b)) return false;
  const ua = strengthUnit(read);
  const ub = strengthUnit(stocked);
  return !ua || !ub || ua === ub;
}

export type VisionCandidate = {
  id: string;
  brandName: string;
  strength: string | null;
  genericName: string | null;
  manufacturer: string | null;
  dosageForm: string | null;
};

export type VisionMatch<T extends VisionCandidate> = {
  entry: T;
  score: number;
  /** Clear single match vs close alternatives to pick from. */
  clear: boolean;
  alternatives: T[];
  /** Brand read exactly (not contains / one-letter typo). */
  brandExact: boolean;
  /** Strength read exactly, number + unit. */
  strengthExact: boolean;
  /** Form token overlap; null when either side has no form. */
  formMatches: boolean | null;
  /** Score gap to the runner-up (Infinity when alone). */
  margin: number;
};

function editDistance(a: string, b: string): number {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
  return dp[a.length][b.length];
}

const tokens = (s: string | null | undefined) =>
  (s ?? "").toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 3);

/**
 * Match the identification against stocked medicines.
 * Brand must match (exact normalised, one contains the
 * other, or one-letter OCR typo on a longer brand);
 * strength, company, generic and form break ties between
 * same-brand entries. A wrong-strength-only match is
 * returned unclear so the counter picks — never auto-added.
 */
export function matchVisionMedicine<T extends VisionCandidate>(
  idn: VisionIdentification,
  candidates: T[],
): VisionMatch<T> | null {
  const brand = norm(idn.brand);
  if (!brand) return null;
  const sNum = strengthNum(idn.strength);
  const scored = candidates
    .map((entry) => {
      const b = norm(entry.brandName);
      let score = 0;
      let brandScore = 0;
      if (b === brand) brandScore = 100;
      else if (b.includes(brand) || brand.includes(b)) brandScore = 70;
      else if (brand.length >= 5 && editDistance(b, brand) <= 1)
        brandScore = 55;
      else return null;
      score += brandScore;
      if (sNum && strengthNum(entry.strength) === sNum) score += 40;
      else if (sNum && entry.strength) score -= 30;
      const companyHit = tokens(idn.company).some((w) =>
        tokens(entry.manufacturer).includes(w),
      );
      if (companyHit) score += 15;
      const genericHit = tokens(idn.generic).some((w) =>
        tokens(entry.genericName).includes(w),
      );
      if (genericHit) score += 10;
      let formMatches: boolean | null = null;
      if (idn.form && entry.dosageForm) {
        formMatches = tokens(idn.form).some((w) =>
          tokens(entry.dosageForm).includes(w),
        );
        if (formMatches) score += 10;
      }
      return { entry, score, brandScore, formMatches };
    })
    .filter(
      (
        x,
      ): x is {
        entry: T;
        score: number;
        brandScore: number;
        formMatches: boolean | null;
      } => x !== null,
    )
    .sort((a, b) => b.score - a.score);
  if (scored.length === 0) return null;
  const [top, second] = scored;
  const clear =
    top.brandScore >= 70 &&
    top.score >= 100 &&
    (!second || top.score - second.score >= 20);
  return {
    entry: top.entry,
    score: top.score,
    clear,
    alternatives: scored.slice(1, 4).map((s) => s.entry),
    brandExact: top.brandScore === 100,
    strengthExact: strengthExactlyMatches(idn.strength, top.entry.strength),
    formMatches: top.formMatches,
    margin: second ? top.score - second.score : Number.POSITIVE_INFINITY,
  };
}

/**
 * Auto-add gate (owner 2027-01-01: scanned medicine in the
 * database -> automatic cart add). Deliberately strict,
 * because the model's confidence is self-reported and not
 * calibrated: confidence alone never decides. ALL must hold:
 * - identification confidence >= 0.90 (the confirm card's
 *   low-confidence warning starts below 0.80; auto needs a
 *   clear step above that);
 * - brand read EXACTLY and strength exactly (number + unit)
 *   — a contains/typo brand or a missing strength is a
 *   guess between strengths, so it confirms;
 * - form does not contradict the stocked form;
 * - clear margin >= 20 over the runner-up (same brand +
 *   strength from another company scores within ~15, so
 *   that still confirms — price/stock differ by company);
 * - strip forms: counted qty is certain (no uncertain
 *   pockets, count confidence >= 0.8, a count exists) and
 *   covers the qty being added — a cut strip counted at 7
 *   must not auto-add a whole strip of 10. Non-strip forms
 *   always add 1 unit, so counting does not gate them;
 * - full requested qty fits remaining stock (never a
 *   silent partial add; out of stock confirms instead so
 *   the counter gets the Bring-again prompt).
 */
export const VISION_AUTO_CONFIDENCE = 0.9;
export const VISION_AUTO_MARGIN = 20;
export const VISION_AUTO_COUNT_CONFIDENCE = 0.8;

export type VisionAutoAddReason =
  | "ok"
  | "low_confidence"
  | "not_exact"
  | "close_alternative"
  | "counted_uncertain"
  | "counted_less_than_qty"
  | "out_of_stock"
  | "partial_stock";

export function decideVisionAutoAdd(input: {
  idn: VisionIdentification;
  match: VisionMatch<VisionCandidate>;
  /** Qty the Strip/Pieces mode would add (syrup/drop = 1). */
  requestedQty: number;
  availableQty: number;
  inCartQty: number;
  isStrip: boolean;
}): { auto: boolean; reason: VisionAutoAddReason } {
  const { idn, match } = input;
  if (idn.confidence < VISION_AUTO_CONFIDENCE)
    return { auto: false, reason: "low_confidence" };
  if (!match.brandExact || !match.strengthExact || match.formMatches === false)
    return { auto: false, reason: "not_exact" };
  if (!match.clear || match.margin < VISION_AUTO_MARGIN)
    return { auto: false, reason: "close_alternative" };
  if (input.isStrip) {
    if (
      idn.qtyRemaining === null ||
      (idn.pocketsUncertain ?? 0) > 0 ||
      idn.countConfidence < VISION_AUTO_COUNT_CONFIDENCE
    )
      return { auto: false, reason: "counted_uncertain" };
    if (idn.qtyRemaining < input.requestedQty)
      return { auto: false, reason: "counted_less_than_qty" };
  }
  const room = input.availableQty - Math.max(0, input.inCartQty);
  if (room <= 0) return { auto: false, reason: "out_of_stock" };
  if (room < input.requestedQty)
    return { auto: false, reason: "partial_stock" };
  return { auto: true, reason: "ok" };
}

/** Suggested cart qty: counted qty clamped to stock, at least 1. */
export function clampVisionQty(
  counted: number | null,
  availableQty: number,
  alreadyInCart: number,
): number {
  const room = Math.max(0, availableQty - Math.max(0, alreadyInCart));
  if (room === 0) return 0;
  const want =
    counted === null || counted < 1 ? 1 : Math.round(counted);
  return Math.min(want, room);
}

export const VISION_PROMPT = `You are identifying a medicine strip/box photo from a Bangladeshi pharmacy, usually the foil/back side of a blister strip (possibly cut, some pockets pushed through).
First read brand, strength, generic, company and form from the printed text.
Then count pockets systematically, row by row, left to right, top to bottom. For EVERY pocket decide one state:
- REMAINING: foil is intact and the pocket is a smooth raised bulge/dome (tablet/capsule still inside). Printed text may curve over the bulge. An intact bulge is NOT empty even if it looks shiny or shadowed.
- EMPTY: foil is torn, ripped open, punctured, pushed through, collapsed flat, or the pocket hole is visible.
- UNCERTAIN: you truly cannot tell (glare, finger, blur, cut edge).
Do not assume a pocket is empty just because the strip was cut. Count only pockets actually visible in the photo; a pocket cut off by the photo edge or hidden by a finger is UNCERTAIN, not empty.
Return ONLY JSON with keys: brand, strength, generic, company, form, pockets_total_visible, pockets_empty_or_torn, pockets_uncertain, qty_remaining, confidence (0-1), count_confidence (0-1), reasoning (brief, max 25 words).
qty_remaining = number of REMAINING pockets only. pockets_total_visible must equal qty_remaining + pockets_empty_or_torn + pockets_uncertain. If any pocket is UNCERTAIN, count_confidence must be below 0.7. Do not invent a brand you cannot read; use null.`;

/**
 * Tested 2027-01-01 on the owner's 6 strip photos:
 * Flash-Lite read name/strength 6/6 in ~1.5s but counted an
 * intact 2-pc Almex strip as 0 (false-high confidence);
 * 3.8-Flash (low thinking, ~3-9s) counted it 2. Free quota
 * is ~500/day Lite vs ~20/day Flash, so Lite identifies and
 * Flash recounts only the suspicious counts: qty 0 (a strip
 * being sold rarely has none left), uncertain pockets, or
 * low count confidence. Qty stays editable on the confirm
 * card; auto-add additionally requires a certain count.
 */
export function needsVisionRecount(idn: VisionIdentification): boolean {
  return (
    idn.qtyRemaining === null ||
    idn.qtyRemaining === 0 ||
    (idn.pocketsUncertain ?? 0) > 0 ||
    idn.countConfidence < 0.8
  );
}

/** Take the recount's pocket numbers when it read the same brand. */
export function mergeVisionRecount(
  primary: VisionIdentification,
  recount: VisionIdentification | null,
): VisionIdentification {
  if (!recount || recount.qtyRemaining === null) return primary;
  if (norm(recount.brand) !== norm(primary.brand)) return primary;
  return {
    ...primary,
    pocketsTotalVisible: recount.pocketsTotalVisible,
    pocketsEmptyOrTorn: recount.pocketsEmptyOrTorn,
    pocketsUncertain: recount.pocketsUncertain,
    qtyRemaining: recount.qtyRemaining,
    countConfidence: recount.countConfidence,
  };
}
