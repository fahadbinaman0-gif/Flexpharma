import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { normalizeSearchText } from "@/lib/search";
import {
  SHELVES,
  SHELF_LABEL_KEYS,
  checkShelfPlanLimit,
  getShelf,
  normalizeShelfPrice,
  planShelfItem,
  planShelfSelections,
  shelfItemId,
  shouldShowWelcome,
  type ShelfItemState,
  type ShelfSelectionInput,
} from "@/lib/shelf-setup";
import { dictionaries } from "@/lib/i18n/dictionary";

/**
 * Welcome setup + shelf categories (2026-12-11; expanded to 20
 * shelves / 554 catalog-verified medicines 2026-12-12): curated shelves
 * like Primary medicines, tick-to-stock with the import's expiry
 * rule (stock is never guessed), already-stocked rows skipped,
 * plan limit preflighted, and a dismissal that stops the welcome
 * banner nagging.
 */
const read = (rel: string) =>
  readFileSync(path.resolve(__dirname, "../../", rel), "utf8");

const TODAY = "2026-12-11";

function selection(
  patch: Partial<ShelfSelectionInput> = {},
): ShelfSelectionInput {
  return {
    itemId: "napa|paracetamol|500mg|tablet",
    state: "new",
    ticked: true,
    quantity: "100",
    sellingPrice: "1.20",
    purchasePrice: "0.90",
    expiryDate: "2028-06-30",
    ...patch,
  };
}

describe("SHELVES data integrity", () => {
  it("has the twenty shelves, each with a dictionary label in both languages", () => {
    expect(SHELVES).toHaveLength(20);
    for (const shelf of SHELVES) {
      const key = SHELF_LABEL_KEYS[shelf.id];
      expect(dictionaries.en.welcomeSetup.shelves[key].name).not.toBe("");
      expect(dictionaries.bn.welcomeSetup.shelves[key].name).not.toBe("");
      expect(getShelf(shelf.id)).toBe(shelf);
    }
    expect(getShelf("nope")).toBeNull();
  });

  it("every item has a brand, generic, strength and form", () => {
    for (const shelf of SHELVES) {
      expect(shelf.items.length).toBeGreaterThan(0);
      for (const item of shelf.items) {
        expect(item.brand_name.trim()).not.toBe("");
        expect(item.generic_name.trim()).not.toBe("");
        expect(item.strength.trim()).not.toBe("");
        expect(item.dosage_form.trim()).not.toBe("");
      }
    }
  });

  it("no duplicated need (generic + strength + form) within or across shelves", () => {
    const needs = SHELVES.flatMap((shelf) =>
      shelf.items.map((item) =>
        [item.generic_name, item.strength, item.dosage_form]
          .map((part) => normalizeSearchText(part))
          .join("|"),
      ),
    );
    expect(new Set(needs).size).toBe(needs.length);
  });

  it("no duplicated curated row, and item ids are unique", () => {
    const ids = SHELVES.flatMap((shelf) => shelf.items.map(shelfItemId));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("shelf counts are the curated list lengths, never borrowed numbers", () => {
    const counts = Object.fromEntries(
      SHELVES.map((shelf) => [shelf.id, shelf.items.length]),
    );
    expect(counts).toEqual({
      "pain-fever": 36,
      antibiotics: 51,
      "malaria-parasites": 16,
      stomach: 36,
      "cough-allergy": 30,
      asthma: 19,
      "heart-bp": 55,
      "diabetes-hormones": 30,
      "brain-mental": 49,
      "womens-health": 23,
      "mens-health": 11,
      skin: 35,
      "eye-ear": 33,
      "mouth-dental": 11,
      vitamins: 26,
      "baby-mother": 15,
      "personal-care": 12,
      "sexual-health": 10,
      "first-aid": 11,
      hospital: 45,
    });
    const page = read("src/components/setup/setup-welcome.tsx");
    expect(page).toContain("shelf.items.length");
  });
});

describe("shouldShowWelcome (dismissal logic)", () => {
  const base = {
    role: "owner" as const,
    medicineCount: 0,
    sellableBatches: 0,
    dismissedAt: null,
  };

  it("shows for a new pharmacy's Owner and Manager", () => {
    expect(shouldShowWelcome(base)).toBe(true);
    expect(shouldShowWelcome({ ...base, role: "manager" })).toBe(true);
  });

  it("never shows to Staff or a signed-out role", () => {
    expect(shouldShowWelcome({ ...base, role: "staff" })).toBe(false);
    expect(shouldShowWelcome({ ...base, role: null })).toBe(false);
  });

  it("stops once dismissed, and once medicines or stock exist", () => {
    expect(
      shouldShowWelcome({ ...base, dismissedAt: "2026-12-11T10:00:00Z" }),
    ).toBe(false);
    expect(shouldShowWelcome({ ...base, medicineCount: 1 })).toBe(false);
    expect(shouldShowWelcome({ ...base, sellableBatches: 1 })).toBe(false);
  });
});

describe("planShelfItem (ticked-item validation)", () => {
  it("a complete ticked row stocks, with paisa-exact price strings", () => {
    const plan = planShelfItem(selection(), TODAY);
    expect(plan.action).toBe("stock");
    expect(plan.quantity).toBe(100);
    expect(plan.sellingPrice).toBe("1.20");
    expect(plan.purchasePrice).toBe("0.90");
    expect(plan.expiryDate).toBe("2028-06-30");
  });

  it("blank purchase price is saved as ৳0", () => {
    const plan = planShelfItem(selection({ purchasePrice: "" }), TODAY);
    expect(plan.action).toBe("stock");
    expect(plan.purchasePrice).toBe("0.00");
  });

  it("ticked without expiry is medicine-only, never guessed stock", () => {
    const plan = planShelfItem(selection({ expiryDate: "" }), TODAY);
    expect(plan.action).toBe("medicine_only");
    expect(plan.reason).toBe("incompleteStock");
  });

  it("ticked without quantity or selling price is medicine-only", () => {
    expect(planShelfItem(selection({ quantity: "" }), TODAY).action).toBe(
      "medicine_only",
    );
    expect(planShelfItem(selection({ quantity: "0" }), TODAY).action).toBe(
      "medicine_only",
    );
    expect(
      planShelfItem(selection({ sellingPrice: "" }), TODAY).action,
    ).toBe("medicine_only");
  });

  it("incomplete stock on an existing medicine is an error, not a skip", () => {
    const plan = planShelfItem(
      selection({ state: "exists", expiryDate: "" }),
      TODAY,
    );
    expect(plan.action).toBe("invalid");
    expect(plan.reason).toBe("incompleteStock");
  });

  it("typed-but-wrong values are invalid", () => {
    expect(planShelfItem(selection({ quantity: "2.5" }), TODAY).reason).toBe(
      "quantityInvalid",
    );
    expect(planShelfItem(selection({ quantity: "-3" }), TODAY).reason).toBe(
      "quantityInvalid",
    );
    expect(
      planShelfItem(selection({ sellingPrice: "0" }), TODAY).reason,
    ).toBe("sellingPriceInvalid");
    expect(
      planShelfItem(selection({ sellingPrice: "1.234" }), TODAY).reason,
    ).toBe("sellingPriceInvalid");
    expect(
      planShelfItem(selection({ purchasePrice: "abc" }), TODAY).reason,
    ).toBe("purchasePriceInvalid");
    expect(
      planShelfItem(selection({ expiryDate: "2028-02-30" }), TODAY).reason,
    ).toBe("expiryInvalid");
    expect(
      planShelfItem(selection({ expiryDate: "2026-12-10" }), TODAY).reason,
    ).toBe("expiryPast");
  });

  it("expiry today (Dhaka) is still sellable", () => {
    expect(
      planShelfItem(selection({ expiryDate: TODAY }), TODAY).action,
    ).toBe("stock");
  });

  it("unticked rows skip; already-stocked rows skip even when ticked", () => {
    expect(planShelfItem(selection({ ticked: false }), TODAY)).toMatchObject({
      action: "skip",
      reason: "notTicked",
    });
    expect(
      planShelfItem(selection({ state: "stocked" }), TODAY),
    ).toMatchObject({ action: "skip", reason: "alreadyStocked" });
  });

  it("an unresolved row can never be ticked into stock", () => {
    expect(
      planShelfItem(selection({ state: "unresolved" }), TODAY),
    ).toMatchObject({ action: "invalid", reason: "notInCatalogue" });
  });
});

describe("normalizeShelfPrice", () => {
  it("normalises decimal text without floats", () => {
    expect(normalizeShelfPrice("12")).toBe("12.00");
    expect(normalizeShelfPrice("12.5")).toBe("12.50");
    expect(normalizeShelfPrice("0.90")).toBe("0.90");
    expect(normalizeShelfPrice(" 7.05 ")).toBe("7.05");
  });

  it("refuses anything that is not paisa-exact decimal text", () => {
    expect(normalizeShelfPrice("")).toBeNull();
    expect(normalizeShelfPrice("-1")).toBeNull();
    expect(normalizeShelfPrice("1.234")).toBeNull();
    expect(normalizeShelfPrice("1,200")).toBeNull();
    expect(normalizeShelfPrice("abc")).toBeNull();
  });
});

describe("checkShelfPlanLimit", () => {
  it("counts only rows that create a new medicine", () => {
    const inputs = [
      selection({ itemId: "a", state: "new" }),
      selection({ itemId: "b", state: "new", expiryDate: "" }),
      selection({ itemId: "c", state: "exists" }),
      selection({ itemId: "d", state: "stocked" }),
      selection({ itemId: "e", state: "new", ticked: false }),
    ];
    const states = new Map<string, ShelfItemState>(
      inputs.map((input) => [input.itemId, input.state]),
    );
    const plans = planShelfSelections(inputs, TODAY);
    const check = checkShelfPlanLimit(498, plans, states, 500);
    expect(check.newMedicines).toBe(2);
    expect(check.exceeded).toBe(false);
    expect(checkShelfPlanLimit(499, plans, states, 500).exceeded).toBe(true);
    expect(checkShelfPlanLimit(499, plans, states, null).exceeded).toBe(
      false,
    );
  });
});

describe("shelf setup wiring (static)", () => {
  it("the server gate mirrors the import: both modules + Owner/Manager", () => {
    const server = read("src/lib/server/shelf-setup.ts");
    expect(server).toContain('requirePermission("medicines.manage")');
    expect(server).toContain('requirePermission("inventory.manage")');
    expect(server).toContain('ctx.membership.role === "staff"');
  });

  it("stock goes through add_batch and cost is hidden server-side", () => {
    const server = read("src/lib/server/shelf-setup.ts");
    expect(server).toContain('supabase.rpc("add_batch"');
    expect(server).toContain('canPerform(ctx.membership.role, "cost.view")');
    expect(server).toContain("SHELF-");
  });

  it("dismissal degrades gracefully before migration 0047", () => {
    const server = read("src/lib/server/shelf-setup.ts");
    expect(server).toContain("welcome_setup_dismissed_at");
    expect(server).toContain('supabase.rpc("dismiss_welcome_setup"');
    const migration = read("supabase/migrations/0047_appointments.sql");
    expect(migration).toContain(
      "add column if not exists welcome_setup_dismissed_at",
    );
    expect(migration).toContain("dismiss_welcome_setup");
    expect(migration).toContain("revoke all on function");
  });

  it("welcome choices link to catalogue, shelves and import", () => {
    const page = read("src/components/setup/setup-welcome.tsx");
    expect(page).toContain('href="/medicines/catalog"');
    expect(page).toContain('href="/medicines/import"');
    expect(page).toContain("DismissWelcomeButton");
    const dashboard = read("src/app/(dashboard)/dashboard/page.tsx");
    expect(dashboard).toContain("shouldShowWelcome");
    expect(dashboard).toContain('href="/setup"');
    const medicines = read("src/app/(dashboard)/medicines/page.tsx");
    expect(medicines).toContain('href="/setup"');
  });
});
