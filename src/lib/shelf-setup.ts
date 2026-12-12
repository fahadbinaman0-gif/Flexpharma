import { checkImportPlanLimit } from "@/lib/medicine-import";
import type { PrimaryMedicineKey } from "@/lib/primary-medicines";
import { normalizeSearchText } from "@/lib/search";
import type { Dictionary } from "@/lib/i18n/dictionary";
import type { AppRole } from "@/lib/supabase/database.types";

/**
 * Welcome setup + shelf categories (owner request 2026-12-11, from
 * PharmaTrack screenshots: "Welcome — let's get your pharmacy
 * selling" with a "go shelf by shelf" choice, and "Pick a shelf to
 * set up").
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
  | "stomach"
  | "cough-allergy"
  | "diabetes-hormones"
  | "heart-bp"
  | "asthma"
  | "skin"
  | "eye-ear"
  | "vitamins";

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
  stomach: "stomach",
  "cough-allergy": "coughAllergy",
  "diabetes-hormones": "diabetesHormones",
  "heart-bp": "heartBp",
  asthma: "asthma",
  skin: "skin",
  "eye-ear": "eyeEar",
  vitamins: "vitamins",
};

export const SHELVES: Shelf[] = [
  {
    id: "pain-fever",
    items: [
      { brand_name: "Napa", generic_name: "Paracetamol", strength: "500 mg", dosage_form: "Tablet" },
      { brand_name: "Napa", generic_name: "Paracetamol", strength: "120 mg/5 ml", dosage_form: "Syrup" },
      { brand_name: "Flamex    400", generic_name: "Ibuprofen", strength: "400 mg", dosage_form: "Tablet" },
      { brand_name: "Jefenac", generic_name: "Diclofenac Sodium", strength: "50 mg", dosage_form: "Tablet" },
      { brand_name: "Tolec    10", generic_name: "Ketorolac Tromethamine", strength: "10 mg", dosage_form: "Tablet" },
      { brand_name: "Ecosprin    75", generic_name: "Aspirin", strength: "75 mg", dosage_form: "Tablet" },
      { brand_name: "Anadol", generic_name: "Tramadol Hydrochloride", strength: "50 mg", dosage_form: "Capsule" },
    ],
  },
  {
    id: "antibiotics",
    items: [
      { brand_name: "Fimoxyl    250", generic_name: "Amoxicillin", strength: "250 mg", dosage_form: "Capsule" },
      { brand_name: "Amotid    500", generic_name: "Amoxicillin", strength: "500 mg", dosage_form: "Capsule" },
      { brand_name: "Zimax 500", generic_name: "Azithromycin", strength: "500 mg", dosage_form: "Tablet" },
      { brand_name: "Cefim-3    200", generic_name: "Cefixime", strength: "200 mg", dosage_form: "Capsule" },
      { brand_name: "Cipro A   500", generic_name: "Ciprofloxacin", strength: "500 mg", dosage_form: "Tablet" },
      { brand_name: "Flagyl    400", generic_name: "Metronidazole", strength: "400 mg", dosage_form: "Tablet" },
      { brand_name: "Co-Clav 625", generic_name: "Amoxicillin + Clavulanic Acid", strength: "500 mg + 125 mg", dosage_form: "Tablet" },
      { brand_name: "Doxilin    100", generic_name: "Doxycycline", strength: "100 mg", dosage_form: "Capsule" },
      { brand_name: "Candid 150", generic_name: "Fluconazole", strength: "150 mg", dosage_form: "Capsule" },
      { brand_name: "Sintel    400", generic_name: "Albendazole", strength: "400 mg", dosage_form: "Tablet" },
    ],
  },
  {
    id: "stomach",
    items: [
      { brand_name: "Seclo 20", generic_name: "Omeprazole", strength: "20 mg", dosage_form: "Capsule" },
      { brand_name: "Maxpro    20", generic_name: "Esomeprazole", strength: "20 mg", dosage_form: "Tablet" },
      { brand_name: "Pantobex    20", generic_name: "Pantoprazole", strength: "20 mg", dosage_form: "Tablet" },
      { brand_name: "Motigut", generic_name: "Domperidone", strength: "10 mg", dosage_form: "Tablet" },
      { brand_name: "Emeset 8", generic_name: "Ondansetron", strength: "8 mg", dosage_form: "Tablet" },
      { brand_name: "Orsaline-N", generic_name: "Anhydrous Glucose + Potassium Chloride + Sodium Chloride + Trisodium Citrate", strength: "6.75 gm + 750 mg + 1.3 gm + 1.45 gm", dosage_form: "Oral Saline" },
      { brand_name: "Imotil", generic_name: "Loperamide Hydrochloride", strength: "2 mg", dosage_form: "Capsule" },
      { brand_name: "Dulcolax", generic_name: "Bisacodyl", strength: "5 mg", dosage_form: "Tablet" },
    ],
  },
  {
    id: "cough-allergy",
    items: [
      { brand_name: "Alatrol    10", generic_name: "Cetirizine Dihydrochloride", strength: "10 mg", dosage_form: "Tablet" },
      { brand_name: "Loratin", generic_name: "Loratadine", strength: "10 mg", dosage_form: "Tablet" },
      { brand_name: "Fexon 120", generic_name: "Fexofenadine Hydrochloride", strength: "120 mg", dosage_form: "Tablet" },
      { brand_name: "Histin", generic_name: "Chlorpheniramine Maleate", strength: "4 mg", dosage_form: "Tablet" },
      { brand_name: "Deslor", generic_name: "Desloratadine", strength: "5 mg", dosage_form: "Tablet" },
      { brand_name: "Dexamethasone", generic_name: "Dexamethasone", strength: ".5 mg", dosage_form: "Tablet" },
    ],
  },
  {
    id: "diabetes-hormones",
    items: [
      { brand_name: "Glucomet    500", generic_name: "Metformin Hydrochloride", strength: "500 mg", dosage_form: "Tablet" },
      { brand_name: "Daonil", generic_name: "Glibenclamide", strength: "5 mg", dosage_form: "Tablet" },
      { brand_name: "Diamicron", generic_name: "Gliclazide", strength: "80 mg", dosage_form: "Tablet" },
      { brand_name: "Januvia", generic_name: "Sitagliptin", strength: "100 mg", dosage_form: "Tablet" },
      { brand_name: "Galvus", generic_name: "Vildagliptin", strength: "50 mg", dosage_form: "Tablet" },
      { brand_name: "Amaryl", generic_name: "Glimepiride", strength: "2 mg", dosage_form: "Tablet" },
      { brand_name: "Thyrox", generic_name: "Levothyroxine Sodium", strength: "50 mcg", dosage_form: "Tablet" },
    ],
  },
  {
    id: "heart-bp",
    items: [
      { brand_name: "Losacard    50", generic_name: "Losartan Potassium", strength: "50 mg", dosage_form: "Tablet" },
      { brand_name: "Amlowide    5", generic_name: "Amlodipine", strength: "5 mg", dosage_form: "Tablet" },
      { brand_name: "Atenolol 50", generic_name: "Atenolol", strength: "50 mg", dosage_form: "Tablet" },
      { brand_name: "Atasin    10", generic_name: "Atorvastatin", strength: "10 mg", dosage_form: "Tablet" },
      { brand_name: "Bisoprolol", generic_name: "Bisoprolol Fumarate", strength: "5 mg", dosage_form: "Tablet" },
      { brand_name: "Lasix", generic_name: "Furosemide", strength: "40 mg", dosage_form: "Tablet" },
      { brand_name: "Spironolactone", generic_name: "Spironolactone", strength: "25 mg", dosage_form: "Tablet" },
      { brand_name: "Clopidogrel", generic_name: "Clopidogrel", strength: "75 mg", dosage_form: "Tablet" },
    ],
  },
  {
    id: "asthma",
    items: [
      { brand_name: "Azmasol   HFA", generic_name: "Salbutamol", strength: "100 mcg/Metered Inhalation", dosage_form: "Aerosol Inhalation" },
      { brand_name: "Monasic 10", generic_name: "Montelukast", strength: "10 mg", dosage_form: "Tablet" },
      { brand_name: "Solone    5", generic_name: "Prednisolone", strength: "5 mg", dosage_form: "Tablet" },
      { brand_name: "Sultolin", generic_name: "Salbutamol", strength: "2 mg/5 ml", dosage_form: "Syrup" },
      { brand_name: "Theophylline", generic_name: "Theophylline", strength: "200 mg", dosage_form: "Tablet" },
      { brand_name: "Budecort", generic_name: "Budesonide", strength: "200 mcg", dosage_form: "Inhaler" },
    ],
  },
  {
    id: "skin",
    items: [
      { brand_name: "Clotrimazole", generic_name: "Clotrimazole", strength: "10 mg/gm", dosage_form: "Cream" },
      { brand_name: "Betnovate", generic_name: "Betamethasone Valerate", strength: "1 mg/gm", dosage_form: "Cream" },
      { brand_name: "Fucidin", generic_name: "Fusidic Acid", strength: "20 mg/gm", dosage_form: "Cream" },
      { brand_name: "Bactroban", generic_name: "Mupirocin", strength: "20 mg/gm", dosage_form: "Ointment" },
      { brand_name: "Hydrocortisone", generic_name: "Hydrocortisone", strength: "10 mg/gm", dosage_form: "Cream" },
      { brand_name: "Nizoral", generic_name: "Ketoconazole", strength: "20 mg/gm", dosage_form: "Shampoo" },
      { brand_name: "Permethrin", generic_name: "Permethrin", strength: "50 mg/gm", dosage_form: "Cream" },
    ],
  },
  {
    id: "eye-ear",
    items: [
      { brand_name: "Ciprocin", generic_name: "Ciprofloxacin", strength: "3 mg/ml", dosage_form: "Eye Drops" },
      { brand_name: "Gentamicin", generic_name: "Gentamicin Sulphate", strength: "3 mg/ml", dosage_form: "Eye Drops" },
      { brand_name: "Chloramphenicol", generic_name: "Chloramphenicol", strength: "5 mg/ml", dosage_form: "Eye Drops" },
      { brand_name: "Timolol", generic_name: "Timolol Maleate", strength: "5 mg/ml", dosage_form: "Eye Drops" },
      { brand_name: "Tears Naturale", generic_name: "Hypromellose", strength: "3 mg/ml", dosage_form: "Eye Drops" },
      { brand_name: "Clotrimazole", generic_name: "Clotrimazole", strength: "10 mg/ml", dosage_form: "Ear Drops" },
    ],
  },
  {
    id: "vitamins",
    items: [
      { brand_name: "Zenc  DT  20", generic_name: "Zinc", strength: "20 mg", dosage_form: "Tablet" },
      { brand_name: "Vitamin B Complex", generic_name: "Nicotinamide + Pyridoxine Hydrochloride + Riboflavin + Vitamin B1", strength: "20 mg + 2 mg + 2 mg + 5 mg", dosage_form: "Tablet" },
      { brand_name: "Calbon D", generic_name: "Calcium + Vitamin D3", strength: "500 mg + 200 IU", dosage_form: "Tablet" },
      { brand_name: "Ferofol Z", generic_name: "Ferrous Sulphate + Folic Acid + Zinc", strength: "150 mg + 500 mcg + 22.5 mg", dosage_form: "Capsule" },
      { brand_name: "Ceevit", generic_name: "Ascorbic Acid", strength: "250 mg", dosage_form: "Tablet" },
      { brand_name: "D-Rise", generic_name: "Cholecalciferol", strength: "20000 IU", dosage_form: "Capsule" },
      { brand_name: "Folison", generic_name: "Folic Acid", strength: "5 mg", dosage_form: "Tablet" },
    ],
  },
];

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
