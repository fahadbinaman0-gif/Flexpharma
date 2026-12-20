/**
 * Strip (pata) pricing display helpers (owner, 2026-12-19).
 *
 * Pharmacists mostly sell by the strip, but stock, quantity and
 * money stay in single pieces internally — that never changes, so
 * totals stay exact. These helpers only READ the medicine's
 * free-text pack_size ("10 tablets", "10", "10's") to show the
 * strip price beside the piece price and to add a whole strip in
 * one tap. Unknown or ambiguous pack sizes return null and the
 * POS shows the plain piece price, exactly as before.
 */

/**
 * Pieces in one strip from pack_size text, or null when not a
 * simple count. "10 tablets" → 10, "10" → 10, "10's" → 10.
 * "1 x 10" / "3x10" (box wording) and "100 ml" style sizes are
 * ambiguous, so they return null rather than guess a strip.
 */
export function piecesPerStrip(packSize: string | null | undefined): number | null {
  if (!packSize) return null;
  const text = packSize.trim().toLowerCase();
  // Box wording like "3 x 10" — which number is the strip is a guess.
  if (/\d\s*[x×]\s*\d/.test(text)) return null;
  const match = text.match(
    /^(\d{1,3})(?:\s*(?:'s|s|pcs?|pieces?|tablets?|capsules?|tabs?|caps?))?$/,
  );
  if (!match) return null;
  const pieces = Number(match[1]);
  return pieces > 1 && pieces <= 100 ? pieces : null;
}

/** Strip price = piece price × pieces, exact to the paisa. */
export function stripPrice(unitPrice: number, pieces: number): number {
  return Math.round(unitPrice * pieces * 100) / 100;
}

/**
 * Price entry by strip (owner, 2026-12-20: "batch-e pata-r dam
 * bosano jabe"). The owner types the strip price; storage stays
 * per piece (numeric(12,2)), so the strip price is divided by the
 * pieces and rounded to the nearest paisa (half up, integer paisa
 * maths). Re-opening shows stored × pieces — e.g. ৳100 over 7
 * pieces stores ৳14.29 and re-opens as ৳100.03, which converts
 * back to exactly ৳14.29: stable, no drift on re-save.
 */
export function piecePriceFromStrip(strip: number, pieces: number): number {
  return Math.round(Math.round(strip * 100) / pieces) / 100;
}

/** Entered price → stored per-piece price (plain unit when no strip). */
export function entryPriceToPiece(
  entered: number,
  pieces: number | null,
): number {
  return pieces ? piecePriceFromStrip(entered, pieces) : entered;
}

/** Stored per-piece price → price shown in the entry field. */
export function piecePriceToEntry(
  piece: number,
  pieces: number | null,
): number {
  return pieces ? stripPrice(piece, pieces) : piece;
}

/**
 * Pieces one tap on a POS row adds (owner, 2026-12-19: "tap
 * korlei 1 pata add hobe"). Known strip size → one whole strip;
 * unknown → 1 piece, as before. Capped at the stock still
 * available beyond what is already in the cart, so a strip
 * medicine with fewer pieces left adds just the remainder.
 */
export function tapAddQuantity(
  packSize: string | null | undefined,
  availableQty: number,
  currentQty = 0,
): number {
  const step = piecesPerStrip(packSize) ?? 1;
  return Math.max(0, Math.min(step, availableQty - currentQty));
}

/** Whole strips + leftover pieces in a cart quantity. */
export function stripBreakdown(
  quantity: number,
  pieces: number,
): { strips: number; rest: number } {
  return {
    strips: Math.floor(quantity / pieces),
    rest: quantity % pieces,
  };
}

/**
 * Default pack_size for a newly copied medicine (owner 2026-12-19:
 * "catalog theke auto bosiye dao, vul hole ami thik korbo"). The
 * DGDA catalog (BDMedData) carries NO pack-size field at all, so
 * there is nothing to copy: tablet/capsule strips in Bangladesh
 * most commonly hold 10 pieces, so those start at "10" and the
 * owner edits the exceptions (7/14/15/24…) in the medicine edit
 * form. Every other form (syrup, injection, cream…) gets null —
 * plain piece price, never a guessed strip.
 */
export function defaultPackSize(
  dosageForm: string | null | undefined,
): string | null {
  if (!dosageForm) return null;
  const form = dosageForm.toLowerCase();
  if (/vaginal|pessar|suppositor/.test(form)) return null;
  return /tablet|capsule|caplet/.test(form) ? "10" : null;
}
