import type { AppRole } from "@/lib/supabase/database.types";

/**
 * Onboarding checklist — pure rules (no database, no React),
 * modelled on PharmaTrack's 5-step onboarding checklist, adapted to
 * what Flexpharma actually has.
 *
 * Four steps, each one a real first-time action in the app, each
 * checked off automatically from real data — never from a guess:
 * - profile: the pharmacy's drug licence number is filled in
 *   (name, phone and address are mandatory at signup, so the licence
 *   is the profile field that is still open — and it is the one that
 *   prints on invoices).
 * - medicines: at least one medicine row belongs to the pharmacy
 *   (added from Medicines, the Primary medicines quick-add, or the
 *   catalogue — all three create a medicines row).
 * - stock: at least one batch has sellable stock — unexpired, quantity
 *   on hand >= 1. A medicine with only expired or zero-quantity
 *   batches does NOT count: expired stock can never be sold.
 *   Every batch also carries a selling price by validation
 *   (positiveMoney), so adding stock is also setting the price.
 * - sale: at least one sale row exists. Sale statuses are only
 *   "completed" and "returned", so any row means a sale was made —
 *   a sale that was later returned still counts as a first sale.
 *
 * Deliberately NOT steps: adding staff, recording a purchase, adding
 * a customer. A solo pharmacy may never add staff, and stock can be
 * added without a purchase record, so making those steps would keep
 * the checklist on screen forever for a legitimate, selling pharmacy.
 * The checklist must disappear on its own once a pharmacy is selling.
 *
 * Visibility is data-driven, not a flag: the checklist shows only
 * while at least one step is undone, and only to Owner/Manager —
 * the roles that see the full dashboard overview and can act on every
 * step. Staff never see it (they cannot open Settings or the staff
 * page, and their dashboard is the slimmed-down one).
 */
export type OnboardingStepId = "profile" | "medicines" | "stock" | "sale";

export interface OnboardingChecklistStep {
  id: OnboardingStepId;
  done: boolean;
  /** Short time estimate shown next to the step. */
  minutes: number;
  /** Where the step's action lives. */
  href: string;
}

export interface OnboardingChecklistInput {
  role: AppRole | null;
  profileComplete: boolean;
  medicineCount: number;
  /** Unexpired batches with quantity on hand >= 1. */
  sellableBatches: number;
  /** Sale rows in any status (completed or returned). */
  saleCount: number;
}

export interface OnboardingChecklistResult {
  steps: OnboardingChecklistStep[];
  doneCount: number;
  totalCount: number;
  allDone: boolean;
  /** False once every step is done — an established pharmacy with
   * products, stock and sales never sees the checklist. */
  show: boolean;
}

/** Step order, time estimates and destinations. Fixed here so the
 * page, the component and the tests all agree on them. */
export const ONBOARDING_STEP_DEFS: {
  id: OnboardingStepId;
  minutes: number;
  href: string;
}[] = [
  { id: "profile", minutes: 2, href: "/settings/profile" },
  { id: "medicines", minutes: 2, href: "/medicines" },
  { id: "stock", minutes: 5, href: "/medicines" },
  { id: "sale", minutes: 1, href: "/pos" },
];

export function evaluateOnboardingChecklist(
  input: OnboardingChecklistInput,
): OnboardingChecklistResult {
  const doneById: Record<OnboardingStepId, boolean> = {
    profile: input.profileComplete,
    medicines: input.medicineCount >= 1,
    stock: input.sellableBatches >= 1,
    sale: input.saleCount >= 1,
  };
  const steps: OnboardingChecklistStep[] = ONBOARDING_STEP_DEFS.map(
    (def) => ({ ...def, done: doneById[def.id] }),
  );
  const doneCount = steps.filter((step) => step.done).length;
  const allDone = doneCount === steps.length;
  const show =
    (input.role === "owner" || input.role === "manager") && !allDone;
  return { steps, doneCount, totalCount: steps.length, allDone, show };
}
