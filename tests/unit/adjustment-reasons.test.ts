import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { adjustmentSchema } from "@/lib/validation/inventory";
import {
  ADJUSTMENT_REASONS,
  isAdjustmentMovementType,
  isAdjustmentReason,
  movementReasonLabel,
  type AdjustmentReasonLabels,
} from "@/lib/inventory/adjustment-reasons";

/**
 * Reason-coded stock adjustments (migration 0043).
 *
 * Every manual adjustment carries one reason from the fixed list
 * (damage, theft, expiry, count_correction, other). The reason is
 * required in Zod and again in the adjust_stock() RPC, stored on the
 * stock_movements row, and shown in the batch movement history.
 * Adjustments made before this change have no reason and display as
 * "Not recorded" — a reason is never invented for an old row.
 */

const LABELS: AdjustmentReasonLabels = {
  damage: "Damage",
  theft: "Theft",
  expiry: "Expiry write-off",
  count_correction: "Count correction",
  other: "Other",
};
const NOT_RECORDED = "Not recorded";

const BATCH_ID = "33333333-3333-4333-8333-333333333333";

function adjustment(overrides: Record<string, unknown> = {}) {
  return {
    batchId: BATCH_ID,
    type: "DAMAGE",
    quantity: 5,
    reason: "damage",
    ...overrides,
  };
}

describe("adjustment reason validation", () => {
  it("accepts each of the five fixed reasons", () => {
    for (const reason of ADJUSTMENT_REASONS) {
      expect(adjustmentSchema.safeParse(adjustment({ reason })).success).toBe(
        true,
      );
    }
  });

  it("rejects a missing reason", () => {
    expect(
      adjustmentSchema.safeParse({
        batchId: BATCH_ID,
        type: "DAMAGE",
        quantity: 5,
      }).success,
    ).toBe(false);
  });

  it("rejects an empty reason", () => {
    expect(adjustmentSchema.safeParse(adjustment({ reason: "" })).success).toBe(
      false,
    );
  });

  it("rejects free-text reasons outside the fixed list", () => {
    for (const reason of ["broken", "flood", "Damage", "DAMAGE", "expired"]) {
      expect(adjustmentSchema.safeParse(adjustment({ reason })).success).toBe(
        false,
      );
    }
  });

  it("still accepts an optional note with an 'other' reason", () => {
    const parsed = adjustmentSchema.safeParse(
      adjustment({ reason: "other", note: "Found torn box in store room" }),
    );
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.note).toBe("Found torn box in store room");
    }
  });

  it("still rejects sale / purchase types through the adjustment form", () => {
    expect(adjustmentSchema.safeParse(adjustment({ type: "SALE" })).success).toBe(
      false,
    );
    expect(
      adjustmentSchema.safeParse(adjustment({ type: "PURCHASE" })).success,
    ).toBe(false);
  });
});

describe("adjustment reason helpers", () => {
  it("recognises the four manual adjustment movement types", () => {
    for (const type of ["ADJUSTMENT_IN", "ADJUSTMENT_OUT", "DAMAGE", "EXPIRED"]) {
      expect(isAdjustmentMovementType(type)).toBe(true);
    }
    for (const type of ["PURCHASE", "SALE", "SALE_RETURN", "PURCHASE_RETURN"]) {
      expect(isAdjustmentMovementType(type)).toBe(false);
    }
  });

  it("recognises only the five fixed reasons", () => {
    for (const reason of ADJUSTMENT_REASONS) {
      expect(isAdjustmentReason(reason)).toBe(true);
    }
    expect(isAdjustmentReason("broken")).toBe(false);
    expect(isAdjustmentReason(null)).toBe(false);
    expect(isAdjustmentReason(undefined)).toBe(false);
  });

  it("maps each reason to its label in the movement history", () => {
    for (const reason of ADJUSTMENT_REASONS) {
      expect(
        movementReasonLabel(
          { type: "DAMAGE", adjustment_reason: reason },
          LABELS,
          NOT_RECORDED,
        ),
      ).toBe(LABELS[reason]);
    }
  });

  it("shows 'Not recorded' for an adjustment made before reasons existed", () => {
    for (const type of ["ADJUSTMENT_IN", "ADJUSTMENT_OUT", "DAMAGE", "EXPIRED"]) {
      expect(
        movementReasonLabel({ type, adjustment_reason: null }, LABELS, NOT_RECORDED),
      ).toBe(NOT_RECORDED);
    }
  });

  it("shows '—' for purchase / sale movements, where no reason applies", () => {
    for (const type of ["PURCHASE", "SALE", "SALE_RETURN", "PURCHASE_RETURN"]) {
      expect(
        movementReasonLabel({ type, adjustment_reason: null }, LABELS, NOT_RECORDED),
      ).toBe("—");
    }
  });

  it("never invents a reason for an unknown stored value", () => {
    expect(
      movementReasonLabel(
        { type: "DAMAGE", adjustment_reason: "something-else" },
        LABELS,
        NOT_RECORDED,
      ),
    ).toBe(NOT_RECORDED);
  });
});

describe("0043 adjustment reasons migration (static checks only — not a live-DB test)", () => {
  const sql = readFileSync(
    path.resolve(__dirname, "../../supabase/migrations/0043_adjustment_reasons.sql"),
    "utf8",
  );

  it("adds a nullable adjustment_reason column to stock_movements", () => {
    expect(sql).toContain("add column if not exists adjustment_reason text");
    expect(sql).toContain("alter table public.stock_movements");
  });

  it("keeps the reason list fixed with a CHECK constraint", () => {
    for (const reason of ADJUSTMENT_REASONS) {
      expect(sql).toContain(`'${reason}'`);
    }
  });

  it("drops the old 4-argument adjust_stock and recreates it with a reason", () => {
    expect(sql).toContain(
      "drop function if exists public.adjust_stock(uuid, text, integer, text)",
    );
    expect(sql).toContain("p_reason text default null");
    expect(sql).toContain("adjustment_reason");
  });

  it("refuses an adjustment without a valid reason in the RPC", () => {
    expect(sql).toContain("A reason is required for a stock adjustment");
    expect(sql).toContain(
      "p_reason not in ('damage', 'theft', 'expiry', 'count_correction', 'other')",
    );
  });

  it("keeps adjust_stock SECURITY DEFINER and granted to authenticated", () => {
    expect(sql).toContain("security definer");
    expect(sql).toContain(
      "grant execute on function public.adjust_stock(uuid, text, integer, text, text) to authenticated",
    );
  });

  it("never contains a real secret or credential", () => {
    expect(sql.toLowerCase()).not.toContain("service_role");
    expect(sql).not.toMatch(/sk-[a-z0-9]/i);
  });
});

describe("adjustment reason wiring (static checks)", () => {
  it("passes the validated reason to the adjust_stock RPC", () => {
    const actions = readFileSync(
      path.resolve(__dirname, "../../src/lib/server/inventory-actions.ts"),
      "utf8",
    );
    expect(actions).toContain("p_reason: parsed.data.reason");
    expect(actions).toContain('reason: formData.get("reason")');
  });

  it("offers the reason select with all five options in the form", () => {
    const form = readFileSync(
      path.resolve(
        __dirname,
        "../../src/components/inventory/adjustment-form.tsx",
      ),
      "utf8",
    );
    for (const reason of ADJUSTMENT_REASONS) {
      expect(form).toContain(`value="${reason}"`);
    }
    expect(form).toContain('id="reason"');
  });

  it("shows a Reason column in the batch movement history", () => {
    const page = readFileSync(
      path.resolve(
        __dirname,
        "../../src/app/(dashboard)/inventory/[id]/page.tsx",
      ),
      "utf8",
    );
    expect(page).toContain("t.inventory.adjustmentReason");
    expect(page).toContain("movementReasonLabel(");
    expect(page).toContain("t.inventory.reasonNotRecorded");
  });
});
