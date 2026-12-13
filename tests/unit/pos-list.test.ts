import { describe, expect, it } from "vitest";
import {
  orderPosDefaultList,
  posListControls,
  recentSoldMedicineIds,
  POS_PAGE_SIZE,
  POS_RECENT_COUNT,
  POS_SEARCH_COUNT,
} from "@/lib/pos-list";

/**
 * POS list folding (owner, 2026-12-12): default list shows the 3
 * most recently sold medicines only, "Show more" reveals the rest
 * 5 at a time, and "Show less" appears at the end to fold back.
 */

function entry(id: string) {
  return { medicine: { id } };
}

describe("recentSoldMedicineIds", () => {
  it("orders newest sale first and deduplicates", () => {
    const ids = recentSoldMedicineIds([
      { medicine_id: "a", quantity: 2, quantity_returned: 0, created_at: "2026-12-10T10:00:00Z" },
      { medicine_id: "b", quantity: 1, quantity_returned: 0, created_at: "2026-12-12T09:00:00Z" },
      { medicine_id: "a", quantity: 1, quantity_returned: 0, created_at: "2026-12-11T10:00:00Z" },
      { medicine_id: "c", quantity: 3, quantity_returned: 0, created_at: "2026-12-11T12:00:00Z" },
    ]);
    expect(ids).toEqual(["b", "c", "a"]);
  });

  it("skips fully returned lines but keeps partly returned ones", () => {
    const ids = recentSoldMedicineIds([
      { medicine_id: "gone", quantity: 2, quantity_returned: 2, created_at: "2026-12-12T09:00:00Z" },
      { medicine_id: "kept", quantity: 2, quantity_returned: 1, created_at: "2026-12-12T08:00:00Z" },
    ]);
    expect(ids).toEqual(["kept"]);
  });

  it("returns nothing when nothing has sold", () => {
    expect(recentSoldMedicineIds([])).toEqual([]);
  });
});

describe("orderPosDefaultList", () => {
  const sellable = ["a", "b", "c", "d", "e"].map(entry);

  it("puts the most recently sold first, then the rest in order", () => {
    const ordered = orderPosDefaultList(sellable, ["d", "b"]);
    expect(ordered.map((e) => e.medicine.id)).toEqual([
      "d",
      "b",
      "a",
      "c",
      "e",
    ]);
  });

  it("first 3 are the 3 most recently sold", () => {
    const ordered = orderPosDefaultList(sellable, ["e", "c", "a", "b"]);
    expect(
      ordered.slice(0, POS_RECENT_COUNT).map((e) => e.medicine.id),
    ).toEqual(["e", "c", "a"]);
  });

  it("fills from the existing order when fewer than 3 have sold", () => {
    const ordered = orderPosDefaultList(sellable, ["c"]);
    expect(
      ordered.slice(0, POS_RECENT_COUNT).map((e) => e.medicine.id),
    ).toEqual(["c", "a", "b"]);
  });

  it("keeps the existing order when nothing has sold (new pharmacy)", () => {
    const ordered = orderPosDefaultList(sellable, []);
    expect(ordered.map((e) => e.medicine.id)).toEqual([
      "a",
      "b",
      "c",
      "d",
      "e",
    ]);
  });

  it("ignores recently sold ids with no sellable stock", () => {
    const ordered = orderPosDefaultList(sellable, ["zz", "b"]);
    expect(ordered.map((e) => e.medicine.id)).toEqual([
      "b",
      "a",
      "c",
      "d",
      "e",
    ]);
  });
});

describe("posListControls", () => {
  it("default list: 3 shown, Show more reveals 5, no Show less yet", () => {
    expect(posListControls(3, 13, POS_RECENT_COUNT)).toEqual({
      showMoreCount: 5,
      showLess: false,
    });
  });

  it("Show more count shrinks to what remains", () => {
    expect(posListControls(8, 11, POS_RECENT_COUNT)).toEqual({
      showMoreCount: 3,
      showLess: false,
    });
  });

  it("fully expanded: Show less appears, Show more is gone", () => {
    expect(posListControls(13, 13, POS_RECENT_COUNT)).toEqual({
      showMoreCount: null,
      showLess: true,
    });
    // Overshoot (visible past the end) still counts as the end.
    expect(posListControls(18, 13, POS_RECENT_COUNT).showLess).toBe(true);
  });

  it("no Show less when the whole list fits the first page", () => {
    expect(posListControls(3, 3, POS_RECENT_COUNT)).toEqual({
      showMoreCount: null,
      showLess: false,
    });
    expect(posListControls(2, 2, POS_RECENT_COUNT).showLess).toBe(false);
  });

  it("typed search folds from its own first page of 5", () => {
    expect(posListControls(5, 12, POS_SEARCH_COUNT).showMoreCount).toBe(
      POS_PAGE_SIZE,
    );
    expect(posListControls(12, 12, POS_SEARCH_COUNT).showLess).toBe(true);
    expect(posListControls(5, 5, POS_SEARCH_COUNT).showLess).toBe(false);
  });

  it("catalog sections can use their bigger page size", () => {
    expect(posListControls(8, 30, 8, 10)).toEqual({
      showMoreCount: 10,
      showLess: false,
    });
    expect(posListControls(30, 30, 8, 10).showLess).toBe(true);
  });
});
