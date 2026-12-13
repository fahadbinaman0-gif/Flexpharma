import { checkImportPlanLimit } from "@/lib/medicine-import";
import { SHELVES } from "@/lib/shelf-data";
import type { PrimaryMedicineKey } from "@/lib/primary-medicines";
import { normalizeSearchText } from "@/lib/search";
import type { Dictionary } from "@/lib/i18n/dictionary";
import type { AppRole } from "@/lib/supabase/database.types";

/**
 * Welcome setup + shelf categories (owner request 2026-12-11, from
 * PharmaTrack screenshots: "Welcome — let's get your pharmacy
 * selling" with a "go shelf by shelf" choice, and "Pick a shelf to
 * set up"; expanded 2026-12-12 to the 20 photographed categories
 * with 554 curated medicines — see shelf-data.ts).
 *
 * The shelves are curated in code, exactly like the Primary
 * medicines list (src/lib/primary-medicines.ts): one row per
 * generic + strength + form with a common Bangladeshi brand as the
 * representative. The server resolves each row against the DGDA
 * catalog (medicine_catalog) the same normalised way Primary
 * medicines does, with a brand + generic fallback, and the screen
 * shows the catalog row's own values — nothing is invented. A row
 * that does not resolve stays visible, marked not in the catalogue,
 * and cannot be ticked, so a shelf card's count (the curated list
 * length) always matches what the shelf page lists. PharmaTrack's
 * shelf counts are never used.
 *
 * Pure logic only (no database, no React): the server re-runs the
 * same validation at submit time, so the browser is never trusted.
 */

export type ShelfItemKey = PrimaryMedicineKey;

export type ShelfId =
  | "pain-fever"
  | "antibiotics"
  | "malaria-parasites"
  | "stomach"
  | "cough-allergy"
  | "asthma"
  | "heart-bp"
  | "diabetes-hormones"
  | "brain-mental"
  | "womens-health"
  | "mens-health"
  | "skin"
  | "eye-ear"
  | "mouth-dental"
  | "vitamins"
  | "baby-mother"
  | "personal-care"
  | "sexual-health"
  | "first-aid"
  | "hospital";

export interface Shelf {
  id: ShelfId;
  items: ShelfItemKey[];
}

/** Dictionary key for each shelf's name + hint (EN/BN parity). */
export const SHELF_LABEL_KEYS: Record<
  ShelfId,
  keyof Dictionary["welcomeSetup"]["shelves"]
> = {
  "pain-fever": "painFever",
  antibiotics: "antibiotics",
  "malaria-parasites": "malariaParasites",
  stomach: "stomach",
  "cough-allergy": "coughAllergy",
  asthma: "asthma",
  "heart-bp": "heartBp",
  "diabetes-hormones": "diabetesHormones",
  "brain-mental": "brainMental",
  "womens-health": "womensHealth",
  "mens-health": "mensHealth",
  skin: "skin",
  "eye-ear": "eyeEar",
  "mouth-dental": "mouthDental",
  vitamins: "vitamins",
  "baby-mother": "babyMother",
  "personal-care": "personalCare",
  "sexual-health": "sexualHealth",
  "first-aid": "firstAid",
  hospital: "hospital",
};

/** Curated contents live in shelf-data.ts (554 catalog-verified rows). */
export { SHELVES } from "@/lib/shelf-data";

export function getShelf(id: string): Shelf | null {
  return SHELVES.find((shelf) => shelf.id === id) ?? null;
}

/** Stable identity of one curated row, sent by the browser and
 * re-matched against the curated list on the server. */
export function shelfItemId(item: ShelfItemKey): string {
  return [
    item.brand_name,
    item.generic_name,
    item.strength,
    item.dosage_form,
  ]
    .map((part) => normalizeSearchText(part))
    .join("|");
}

/**
 * The welcome banner on the dashboard: only for a pharmacy with no
 * medicines and no sellable stock yet, only to Owner/Manager (the
 * roles that can act on it), and never again once dismissed
 * ("I'll look around first"). The /setup page itself stays
 * reachable later from the checklist and the Medicines page.
 */
export function shouldShowWelcome(input: {
  role: AppRole | null;
  medicineCount: number;
  sellableBatches: number;
  dismissedAt: string | null;
}): boolean {
  return (
    (input.role === "owner" || input.role === "manager") &&
    input.medicineCount === 0 &&
    input.sellableBatches === 0 &&
    !input.dismissedAt
  );
}

/** Where a curated row stands in this pharmacy. */
export type ShelfItemState =
  /** Not in the pharmacy yet — ticking creates the medicine. */
  | "new"
  /** The medicine exists but has no sellable stock — ticking adds a batch. */
  | "exists"
  /** Sellable stock already covers this generic + strength + form — skipped. */
  | "stocked"
  /** No catalog row resolved — shown, never tickable. */
  | "unresolved";

export interface ShelfSelectionInput {
  itemId: string;
  state: ShelfItemState;
  ticked: boolean;
  /** Raw field text; blank means "not entered". */
  quantity: string;
  sellingPrice: string;
  purchasePrice: string;
  expiryDate: string;
}

export type ShelfItemReason =
  | "notTicked"
  | "alreadyStocked"
  | "notInCatalogue"
  | "incompleteStock"
  | "quantityInvalid"
  | "sellingPriceInvalid"
  | "purchasePriceInvalid"
  | "expiryInvalid"
  | "expiryPast";

export interface ShelfItemPlan {
  itemId: string;
  action: "skip" | "medicine_only" | "stock" | "invalid";
  reason?: ShelfItemReason;
  /** Present only for action "stock". Prices are paisa-exact
   * decimal strings, ready for the add_batch RPC's NUMERIC cast. */
  quantity?: number;
  sellingPrice?: string;
  purchasePrice?: string;
  expiryDate?: string;
}

/** Decimal text with at most 2 fraction digits -> "12.30", or null.
 * String maths only: no JS float ever touches a stored price. */
export function normalizeShelfPrice(raw: string): string | null {
  const text = raw.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return null;
  const [whole, fraction = ""] = text.split(".");
  return `${whole.replace(/^0+(?=\d)/, "")}.${fraction.padEnd(2, "0")}`;
}

function priceIsZero(normalized: string): boolean {
  return /^0\.00$/.test(normalized);
}

/** A real calendar date in YYYY-MM-DD form (no rollover dates). */
export function isValidShelfExpiry(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

/**
 * What one ticked row will do. The expiry rule mirrors the Excel
 * import: stock is never guessed — a ticked NEW medicine without a
 * complete quantity + selling price + expiry is added as a
 * medicine only (no batch), and the result says so. A ticked
 * medicine that already exists has nothing to create, so
 * incomplete stock details there are an error to fix, not a silent
 * skip. Values that were typed but are wrong (quantity not a whole
 * number above zero, selling price ৳0 or with 3 decimals, an
 * expiry in the past) are always errors. A blank purchase price
 * is saved as ৳0, like the import; the server forces ৳0 for roles
 * without cost.view, whatever the browser sends.
 */
export function planShelfItem(
  input: ShelfSelectionInput,
  todayISO: string,
): ShelfItemPlan {
  const { itemId } = input;
  if (!input.ticked) return { itemId, action: "skip", reason: "notTicked" };
  if (input.state === "stocked") {
    return { itemId, action: "skip", reason: "alreadyStocked" };
  }
  if (input.state === "unresolved") {
    return { itemId, action: "invalid", reason: "notInCatalogue" };
  }

  const quantityText = input.quantity.trim();
  const sellingText = input.sellingPrice.trim();
  const purchaseText = input.purchasePrice.trim();
  const expiryText = input.expiryDate.trim();

  // Quantity 0 or blank means "medicine only", like the import.
  let quantity: number | null = null;
  if (quantityText !== "" && quantityText !== "0") {
    if (!/^\d+$/.test(quantityText)) {
      return { itemId, action: "invalid", reason: "quantityInvalid" };
    }
    quantity = Number(quantityText);
    if (!Number.isSafeInteger(quantity) || quantity <= 0) {
      return { itemId, action: "invalid", reason: "quantityInvalid" };
    }
  }

  let sellingPrice: string | null = null;
  if (sellingText !== "") {
    sellingPrice = normalizeShelfPrice(sellingText);
    if (sellingPrice === null || priceIsZero(sellingPrice)) {
      return { itemId, action: "invalid", reason: "sellingPriceInvalid" };
    }
  }

  let purchasePrice = "0.00";
  if (purchaseText !== "") {
    const normalized = normalizeShelfPrice(purchaseText);
    if (normalized === null) {
      return { itemId, action: "invalid", reason: "purchasePriceInvalid" };
    }
    purchasePrice = normalized;
  }

  let expiryDate: string | null = null;
  if (expiryText !== "") {
    if (!isValidShelfExpiry(expiryText)) {
      return { itemId, action: "invalid", reason: "expiryInvalid" };
    }
    if (expiryText < todayISO) {
      return { itemId, action: "invalid", reason: "expiryPast" };
    }
    expiryDate = expiryText;
  }

  if (quantity === null || sellingPrice === null || expiryDate === null) {
    return input.state === "new"
      ? { itemId, action: "medicine_only", reason: "incompleteStock" }
      : { itemId, action: "invalid", reason: "incompleteStock" };
  }

  return {
    itemId,
    action: "stock",
    quantity,
    sellingPrice,
    purchasePrice,
    expiryDate,
  };
}

export function planShelfSelections(
  inputs: ShelfSelectionInput[],
  todayISO: string,
): ShelfItemPlan[] {
  return inputs.map((input) => planShelfItem(input, todayISO));
}

/**
 * Plan medicine limit for a shelf submit: only rows that create a
 * NEW medicine count (medicine-only and stock rows for new items);
 * batches on existing medicines and skipped rows never count. The
 * check itself is the import's, so both paths agree.
 */
export function checkShelfPlanLimit(
  currentMedicines: number,
  plans: ShelfItemPlan[],
  states: Map<string, ShelfItemState>,
  maxMedicines: number | null,
) {
  const newMedicines = plans.filter(
    (plan) =>
      (plan.action === "medicine_only" || plan.action === "stock") &&
      states.get(plan.itemId) === "new",
  ).length;
  return checkImportPlanLimit(currentMedicines, newMedicines, maxMedicines);
}
