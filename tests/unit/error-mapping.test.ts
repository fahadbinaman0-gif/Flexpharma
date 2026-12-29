import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import {
  failWithLocale,
  localizedError,
  mapAuthError,
  mapDbError,
  planLimitMax,
} from "@/lib/server/error-mapping";
import { dictionaries } from "@/lib/i18n/dictionary";
import {
  cashLedgerInShift,
  computeExpectedCashFromLedger,
  computeVariance,
  type ShiftWindow,
} from "@/lib/shifts";

/**
 * Area A-app + C5 (2026-12-28): error codes with EN/BN messages,
 * no raw DB/Auth text to users, masked-view reads, missing
 * subscription guards, rowcount checks, shift ledger preview.
 * Source assertions guard the wiring; behaviour assertions cover
 * the pure mapping/ledger maths. Live DB behaviour needs
 * migration 0055 applied — not proven here.
 */

const root = path.resolve(__dirname, "../..");
const read = (rel: string) => readFileSync(path.join(root, rel), "utf8");

describe("mapDbError", () => {
  it("maps migration 0055 stable codes", () => {
    expect(mapDbError({ message: "module_disabled" })).toBe("moduleDisabled");
    expect(mapDbError({ message: "subscription_locked" })).toBe(
      "subscriptionLocked",
    );
  });

  it("maps known RPC messages", () => {
    expect(mapDbError({ message: "Not enough stock for Napa" })).toBe(
      "notEnoughStock",
    );
    expect(mapDbError({ message: "Payment is more than the amount due" })).toBe(
      "paymentTooMuch",
    );
    expect(mapDbError({ message: "Invalid payment method" })).toBe(
      "invalidPaymentMethod",
    );
    expect(
      mapDbError({
        message: "Your plan allows up to 5 users. Upgrade your plan to add more.",
      }),
    ).toBe("planLimitUsers");
    expect(mapDbError({ message: "forbidden: owner or manager only" })).toBe(
      "forbidden",
    );
    expect(mapDbError({ message: "Branch not found in your pharmacy" })).toBe(
      "branchNotFound",
    );
    expect(mapDbError({ message: "You already have an open shift on this branch" })).toBe(
      "shiftAlreadyOpen",
    );
    expect(mapDbError({ message: "Purchase item not found in this purchase" })).toBe(
      "purchaseNotFound",
    );
    expect(mapDbError({ message: "Refund amount cannot be negative" })).toBe(
      "amountMustBePositive",
    );
    expect(mapDbError({ message: "Opening float cannot be negative" })).toBe(
      "openingFloatInvalid",
    );
    expect(mapDbError({ message: "Counted cash cannot be negative" })).toBe(
      "countedCashInvalid",
    );
    expect(mapDbError({ message: "This batch already exists" })).toBe(
      "alreadyExists",
    );
  });

  it("maps Postgres codes when the message is unknown", () => {
    expect(mapDbError({ message: "duplicate key", code: "23505" })).toBe(
      "alreadyExists",
    );
    expect(mapDbError({ message: "violates check", code: "23514" })).toBe(
      "invalidInput",
    );
    expect(mapDbError({ message: "permission denied", code: "42501" })).toBe(
      "forbidden",
    );
    expect(mapDbError({ message: "no rows", code: "PGRST116" })).toBe(
      "notFound",
    );
  });

  it("never returns raw text: unknown errors use the operation fallback", () => {
    expect(
      mapDbError(
        { message: 'relation "secret_table" does not exist at character 42' },
        "medicineSaveFailed",
      ),
    ).toBe("medicineSaveFailed");
    expect(mapDbError(null)).toBe("generic");
    expect(mapDbError(undefined, "saveFailed")).toBe("saveFailed");
  });

  it("maps auth errors without leaking them", () => {
    expect(mapAuthError({ message: "Invalid login credentials" })).toBe(
      "loginFailed",
    );
    expect(mapAuthError({ message: "User already registered" })).toBe(
      "emailAlreadyHasAccount",
    );
    expect(mapAuthError({ message: "something odd" }, "loginFailed")).toBe(
      "loginFailed",
    );
  });

  it("extracts plan limit numbers for templates", () => {
    expect(planLimitMax("Your Starter plan allows up to 100 medicines.")).toBe(100);
    expect(planLimitMax("no number")).toBeUndefined();
    expect(planLimitMax(null)).toBeUndefined();
  });
});

describe("localized errors", () => {
  it("every error code has EN and BN text, BN is not English", () => {
    const en = dictionaries.en.errors;
    const bn = dictionaries.bn.errors;
    expect(Object.keys(bn).sort()).toEqual(Object.keys(en).sort());
    for (const code of Object.keys(en) as (keyof typeof en)[]) {
      expect(en[code].trim().length, code).toBeGreaterThan(0);
      expect(bn[code].trim().length, code).toBeGreaterThan(0);
      expect(bn[code], code).not.toBe(en[code]);
    }
  });

  it("failWithLocale keeps the backward-compatible shape", () => {
    const result = failWithLocale("moduleDisabled", "bn");
    expect(result.ok).toBe(false);
    expect(result.errorCode).toBe("moduleDisabled");
    expect(result.error).toBe(dictionaries.bn.errors.moduleDisabled);
    const limit = failWithLocale("planLimitBranches", "en", {
      params: { max: 3 },
      upgradeLink: true,
    });
    expect(limit.error).toContain("up to 3 branches");
    expect(limit.error).toContain("Upgrade your plan");
    expect(limit.upgradeLink).toBe(true);
  });

  it("localizedError fills placeholders", () => {
    expect(
      localizedError("inviteForOtherEmail", "en", { email: "a@b.com" }),
    ).toContain("a@b.com");
  });
});

describe("action files use error codes, not raw text", () => {
  const serverDir = path.join(root, "src/lib/server");
  const actionFiles = readdirSync(serverDir).filter(
    (name) => name.endsWith("-actions.ts") && name !== "sale-actions.ts",
  );

  it("no safeDbError/safeAuthError helpers remain outside sale-actions", () => {
    for (const name of actionFiles) {
      const src = readFileSync(path.join(serverDir, name), "utf8");
      expect(src, name).not.toContain("safeDbError");
      expect(src, name).not.toContain("safeAuthError");
    }
  });

  it("no raw English error literals are returned", () => {
    for (const name of actionFiles) {
      const src = readFileSync(path.join(serverDir, name), "utf8");
      const literals = src.match(/error:\s*"[A-Z][^"]*"/g) ?? [];
      // contact-actions returns stable codes by design.
      const bad = literals.filter(
        (literal) => !/error:\s*"(nameInvalid|phoneInvalid|invalid|rate|sendFailed)"/.test(literal),
      );
      expect(bad, name).toEqual([]);
    }
  });

  it("ActionResult carries errorCode alongside localized error", () => {
    const auth = read("src/lib/server/auth-actions.ts");
    expect(auth).toContain("errorCode?: ErrorCode");
  });
});

describe("subscription guards on business writes", () => {
  it("customer/supplier/medicine/branch/shift-open writes are guarded", () => {
    const customers = read("src/lib/server/customer-actions.ts");
    // create + update + deactivate + due payment + due customer
    expect(customers.match(/requireUsableSubscription\(\)/g)?.length).toBe(5);
    const purchases = read("src/lib/server/purchase-actions.ts");
    // supplier create/update/deactivate + purchase create/confirm/pay/reverse
    expect(purchases.match(/requireUsableSubscription\(\)/g)?.length).toBe(7);
    const branch = read("src/lib/server/branch-actions.ts");
    expect(branch.match(/requireUsableSubscription\(\)/g)?.length).toBe(2);
    const shifts = read("src/lib/server/shift-actions.ts");
    // open is guarded; close stays open even when locked (plan exception)
    expect(shifts.match(/requireUsableSubscription\(\)/g)?.length).toBe(1);
    const inventory = read("src/lib/server/inventory-actions.ts");
    expect(inventory).toContain("removeDemoDataAction");
    expect(
      inventory.match(/await requireUsableSubscription\(\);/g)?.length,
    ).toBeGreaterThanOrEqual(10);
  });

  it("AuthError and subscription lock carry error codes", () => {
    const membership = read("src/lib/server/membership.ts");
    expect(membership).toContain("readonly errorCode: ErrorCode");
    expect(membership).toContain('"moduleDisabled"');
    const subscriptions = read("src/lib/server/subscriptions.ts");
    expect(subscriptions).toContain('"subscriptionLocked"');
  });
});

describe("masked-view reads", () => {
  it("purchases, restock, inventory list/update and stock-take actions read masked views", () => {
    expect(read("src/lib/server/purchases.ts")).toContain(
      'from("purchase_items_masked")',
    );
    expect(read("src/lib/server/restock.ts")).toContain(
      'from("purchase_items_masked")',
    );
    const inventory = read("src/lib/server/inventory-actions.ts");
    expect(inventory.match(/inventory_batches_masked/g)?.length).toBe(3);
    expect(inventory).toContain('rpc("update_batch_cost"');
    expect(read("src/lib/server/stock-take-actions.ts")).toContain(
      "inventory_batches_masked",
    );
    expect(read("src/lib/server/return-actions.ts")).toContain(
      'rpc("preview_purchase_refund"',
    );
  });

  it("database types carry 0055 columns, views and RPCs", () => {
    const types = read("src/lib/supabase/database.types.ts");
    for (const needle of [
      "unit_cost: number",
      "cash_refund_amount: number",
      "due_offset_amount: number",
      "payment_method: PaymentMethod",
      "inventory_batches_masked",
      "purchase_items_masked",
      "sale_return_items_masked",
      "purchase_return_items_masked",
      "check_below_cost",
      "preview_purchase_refund",
      "update_batch_cost",
      "cash_in_total: number | null",
    ]) {
      expect(types, needle).toContain(needle);
    }
  });
});

describe("rowcount checks on updates/deactivates", () => {
  it("update/deactivate actions select ids and check length", () => {
    for (const rel of [
      "src/lib/server/customer-actions.ts",
      "src/lib/server/purchase-actions.ts",
      "src/lib/server/inventory-actions.ts",
      "src/lib/server/prescription-actions.ts",
      "src/lib/server/appointment-actions.ts",
      "src/lib/server/settings-actions.ts",
      "src/lib/server/staff-actions.ts",
      "src/lib/server/module-access-actions.ts",
      "src/lib/server/stock-take-actions.ts",
    ]) {
      const src = read(rel);
      expect(src, rel).toContain('.select("id")');
      expect(src, rel).toMatch(/length === 0|length !== rows\.length/);
    }
  });
});

describe("pages use module-aware permission checks", () => {
  it("dashboard/purchases/suppliers/inventory/expenses/customers/sales use canPerformForOrg", () => {
    for (const rel of [
      "src/app/(dashboard)/dashboard/page.tsx",
      "src/app/(dashboard)/purchases/page.tsx",
      "src/app/(dashboard)/purchases/[id]/page.tsx",
      "src/app/(dashboard)/purchases/restock/page.tsx",
      "src/app/(dashboard)/suppliers/page.tsx",
      "src/app/(dashboard)/suppliers/[id]/page.tsx",
      "src/app/(dashboard)/inventory/page.tsx",
      "src/app/(dashboard)/inventory/[id]/page.tsx",
      "src/app/(dashboard)/expenses/page.tsx",
      "src/app/(dashboard)/customers/page.tsx",
      "src/app/(dashboard)/customers/[id]/page.tsx",
      "src/app/(dashboard)/sales/page.tsx",
      "src/app/(dashboard)/sales/[id]/page.tsx",
    ]) {
      const src = read(rel);
      expect(src, rel).toContain("canPerformForOrg");
      expect(src, rel).not.toMatch(/canPerform\(role,/);
    }
  });
});

describe("shift ledger preview (0055)", () => {
  const shift: ShiftWindow = {
    branch_id: "branch-1",
    opened_by: "user-1",
    opened_at: "2026-12-11T06:00:00.000Z",
    closed_at: "2026-12-11T12:00:00.000Z",
  };
  const payment = (over: Partial<Parameters<typeof cashLedgerInShift>[0][number]>) => ({
    branch_id: "branch-1",
    created_by: "user-1",
    direction: "in",
    method: "cash",
    amount: 100,
    created_at: "2026-12-11T08:00:00.000Z",
    ...over,
  });
  const expense = (over: Partial<Parameters<typeof cashLedgerInShift>[1][number]>) => ({
    branch_id: "branch-1",
    created_by: "user-1",
    payment_method: "cash",
    amount: 50,
    created_at: "2026-12-11T09:00:00.000Z",
    ...over,
  });

  it("counts cash in/out and cash expenses, ignores other methods/people/branches", () => {
    const ledger = cashLedgerInShift(
      [
        payment({ amount: 500 }), // cash sale
        payment({ amount: 200 }), // due collection
        payment({ direction: "out", amount: 150 }), // refund
        payment({ method: "bkash", amount: 999 }),
        payment({ created_by: "user-2", amount: 999 }),
        payment({ branch_id: "branch-2", amount: 999 }),
        payment({ created_at: "2026-12-11T05:00:00.000Z", amount: 999 }),
      ],
      [
        expense({ amount: 80 }),
        expense({ payment_method: "bkash", amount: 999 }),
        expense({ created_by: "user-2", amount: 999 }),
      ],
      shift,
    );
    expect(ledger).toEqual({
      cashIn: 700,
      cashInCount: 2,
      cashOut: 150,
      cashOutCount: 1,
      cashExpenses: 80,
    });
    const expected = computeExpectedCashFromLedger(1000, ledger);
    expect(expected).toBe(1470);
    expect(computeVariance(1450, expected)).toBe(-20);
  });

  it("server preview reads payments ledger and cash expenses", () => {
    const server = read("src/lib/server/shifts.ts");
    expect(server).toContain('from("payments")');
    expect(server).toContain('from("expenses")');
    expect(server).toContain("cashLedgerInShift");
    const panel = read("src/components/sales/shift-panel.tsx");
    expect(panel).toContain("cashInSoFar");
    expect(panel).toContain("cashExpensesSoFar");
  });

  it("expenses carry payment_method end to end", () => {
    expect(read("src/lib/server/expense-actions.ts")).toContain(
      "payment_method: paymentMethod",
    );
    expect(read("src/components/expenses/expense-form.tsx")).toContain(
      "paymentMethod",
    );
    expect(dictionaries.bn.expenses.paymentMethods.cash).toBe("নগদ");
  });
});
