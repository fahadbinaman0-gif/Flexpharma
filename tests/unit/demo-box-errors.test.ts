import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * Regression guard for the Phase 13 demo-box fix: the Medicines page
 * demo box must show the server's error when a demo action fails.
 * Before Phase 13 it was two plain <form action={voidWrapper}> forms
 * and the void wrappers swallowed the ActionResult, so a failed
 * removal (e.g. a sale mixing demo and real medicines) showed the
 * user nothing at all.
 */
const demoBox = readFileSync(
  path.resolve(__dirname, "../../src/components/inventory/demo-box.tsx"),
  "utf8",
);
const medicinesPage = readFileSync(
  path.resolve(
    __dirname,
    "../../src/app/(dashboard)/medicines/page.tsx",
  ),
  "utf8",
);
const inventoryActions = readFileSync(
  path.resolve(__dirname, "../../src/lib/server/inventory-actions.ts"),
  "utf8",
);

describe("Demo box shows demo-action errors", () => {
  it("calls the real demo actions and renders their error", () => {
    expect(demoBox).not.toContain("seedDemoDataAction");
    expect(demoBox).toContain("if (demoCount === 0) return null;");
    expect(demoBox).toContain("removeDemoDataAction");
    expect(demoBox).toContain('role="alert"');
    expect(demoBox).toContain("setError(result.error");
    // No silent form-action wrapper is used here.
    expect(demoBox).not.toContain("FormAction");
  });

  it("the Medicines page renders the DemoBox (via the live search), not the void wrappers", () => {
    expect(medicinesPage).toContain("<MedicineLiveSearch");
    expect(medicinesPage).toContain("demoCount={demoCount}");
    expect(medicinesPage).not.toContain("seedDemoDataFormAction");
    expect(medicinesPage).not.toContain("removeDemoDataFormAction");
    // The DemoBox itself lives in the live-search list now.
    const liveSearch = readFileSync(
      path.resolve(
        __dirname,
        "../../src/components/medicines/medicine-live-search.tsx",
      ),
      "utf8",
    );
    expect(liveSearch).toContain("<DemoBox demoCount={demoCount} />");
  });

  it("the swallowed-result demo wrappers are gone", () => {
    expect(inventoryActions).not.toContain("seedDemoDataFormAction");
    expect(inventoryActions).not.toContain("removeDemoDataFormAction");
  });

  it("a blocked removal shows plain words, not the raw database error", () => {
    // remove_demo_data refuses to delete a sale/purchase that mixes
    // demo and real medicines (migration 0013), so the delete fails
    // on the foreign key. The action translates that raw Postgres
    // message into the dictionary's plain sentence, in the user's
    // language — the raw constraint name must never reach the user.
    expect(inventoryActions).toContain("foreign key");
    expect(inventoryActions).toContain("t.inventory.demoBlocked");
    expect(inventoryActions).not.toContain("sale_items_batch_id_fkey");
    expect(inventoryActions).not.toContain("Demo data can't be removed");
  });
});
