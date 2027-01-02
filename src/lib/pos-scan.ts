import { barcodeKey } from "@/lib/barcode";
import { piecesPerStrip } from "@/lib/strip-pricing";

/**
 * Continuous POS scan-to-cart helpers (owner, 2027-01-01:
 * "jotogulo bikri korbo sobgulo scan korbo ... 5 pcs kete
 * bikri korlam setao scan korbo, cart a automatic jog hoye
 * jabe"). Pure logic only — the camera dialog and the POS
 * screen wire it to the cart, so quantity rules and the
 * duplicate-scan guard are unit-testable without a camera.
 */

/** How one scan counts: a whole strip, or a set number of pieces. */
export type ScanQtyMode = "strip" | "pieces";

/** Tablet/capsule/caplet — the forms sold by the strip (pata). */
export function isStripForm(dosageForm: string | null | undefined): boolean {
  if (!dosageForm) return false;
  const form = dosageForm.toLowerCase();
  if (/vaginal|pessar|suppositor/.test(form)) return false;
  return /tablet|capsule|caplet/.test(form);
}

/**
 * Pieces one scan adds, before the stock cap:
 * - Strip/Pieces applies ONLY to tablet/capsule/caplet.
 *   Strip mode: one whole strip (pack_size pieces) when the
 *   pack size is known; 1 otherwise.
 * - Pieces mode: the stepper count (a cut strip).
 * - Syrup/drops/bottle/cream/injection and every other form
 *   always add exactly 1 unit per scan, whatever the mode
 *   or a stray pack_size says, so a leftover "5 pcs" setting
 *   can never put 5 bottles in the cart.
 */
export function scanAddQuantity(input: {
  packSize: string | null | undefined;
  dosageForm: string | null | undefined;
  mode: ScanQtyMode;
  pieces: number;
}): number {
  if (!isStripForm(input.dosageForm)) return 1;
  if (input.mode === "pieces") {
    const pieces = Math.floor(input.pieces);
    return Number.isFinite(pieces) && pieces >= 1 ? pieces : 1;
  }
  return piecesPerStrip(input.packSize) ?? 1;
}

/**
 * The scan delta after the stock cap: never more than the
 * stock still available beyond what is already in the cart.
 * 0 means "no more stock" — the caller shows that and adds
 * nothing.
 */
export function cappedScanQuantity(
  requested: number,
  availableQty: number,
  currentQty: number,
): number {
  return Math.max(
    0,
    Math.min(requested, availableQty - Math.max(0, currentQty)),
  );
}

/**
 * Duplicate-scan guard for continuous scanning. A barcode held
 * in front of the camera decodes on every frame; without this
 * one strip would fill the cart. The same code is accepted
 * again only when it has clearly left the frame (absent for a
 * sustained moment, so one blurred frame cannot re-arm it) or
 * after a 2-second cooldown — scanning the next identical
 * strip deliberately still works. Different codes never block
 * each other, so several boxes in frame together each add once.
 */
export const SCAN_COOLDOWN_MS = 2000;
export const SCAN_ABSENT_MS = 350;
export const SCAN_MIN_GAP_MS = 800;

type GuardRecord = { lastAt: number; absentSince: number | null };

export class ScanDuplicateGuard {
  private records = new Map<string, GuardRecord>();

  /** True when this decode should act (add / link / report). */
  tryAccept(code: string, now: number): boolean {
    const key = barcodeKey(code);
    if (!key) return false;
    const record = this.records.get(key);
    if (!record) {
      this.records.set(key, { lastAt: now, absentSince: null });
      return true;
    }
    const leftFrame =
      record.absentSince !== null &&
      now - record.absentSince >= SCAN_ABSENT_MS &&
      now - record.lastAt >= SCAN_MIN_GAP_MS;
    if (leftFrame || now - record.lastAt >= SCAN_COOLDOWN_MS) {
      record.lastAt = now;
      record.absentSince = null;
      return true;
    }
    // Still in frame — any earlier absence was a blur, not a
    // deliberate removal.
    record.absentSince = null;
    return false;
  }

  /**
   * Tell the guard which codes the latest frame saw, so codes
   * that left the frame start their absence clock.
   */
  noteFrame(presentCodes: Iterable<string>, now: number): void {
    const present = new Set<string>();
    for (const code of presentCodes) {
      const key = barcodeKey(code);
      if (key) present.add(key);
    }
    for (const [key, record] of this.records) {
      if (present.has(key)) {
        record.absentSince = null;
      } else if (record.absentSince === null) {
        record.absentSince = now;
      }
    }
  }

  reset(): void {
    this.records.clear();
  }
}
