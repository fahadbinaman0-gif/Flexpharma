import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * Static guard for the R2 POS redesign (baki added in Phase 16): the
 * counter must show the FEFO batch behind each price, take the amount
 * received and show the change, and offer the keyboard shortcuts.
 * This does not prove the interactions work in a browser — that needs
 * the live check — it only proves the screen shipped with the
 * required pieces.
 */
const posScreen = readFileSync(
  path.resolve(__dirname, "../../src/components/sales/pos-screen.tsx"),
  "utf8",
);

describe("POS screen (R2 redesign)", () => {
  it("shows the FEFO batch line in search results and cart lines", () => {
    expect(posScreen).toContain("t.pos.batchLine");
    expect(posScreen).toContain("batchLine(entry)");
  });

  it("takes cash received and shows the change for cash sales", () => {
    expect(posScreen).toContain("t.pos.cashReceived");
    expect(posScreen).toContain("t.pos.change");
    expect(posScreen).toContain("t.pos.receivedShort");
    expect(posScreen).toContain("t.pos.receivedOver");
    // The sale records what was actually received, capped at the
    // total — the rest becomes the picked customer's due (baki).
    expect(posScreen).toContain('formData.set("paidAmount", String(paid))');
    expect(posScreen).toContain("const paid = Math.min(received, total)");
  });

  it("offers a customer picker so a sale can go on credit (baki)", () => {
    expect(posScreen).toContain("t.pos.pickCustomer");
    expect(posScreen).toContain("searchCustomersAction");
    expect(posScreen).toContain("pickedCustomer");
    expect(posScreen).toContain("t.customers.due");
    // Walk-in sales still need full payment; a picked customer may
    // pay part now.
    expect(posScreen).toContain("received >= total || pickedCustomer !== null");
  });

  it("adds a medicine on Enter — exact barcode first, else first match", () => {
    expect(posScreen).toContain("onSearchKeyDown");
    expect(posScreen).toContain("medicine.barcode");
    expect(posScreen).toContain("addMedicine(matches[0])");
  });

  it("offers / to focus search and Ctrl+Enter to complete the sale", () => {
    expect(posScreen).toContain('event.key === "/"');
    expect(posScreen).toContain("requestSubmit()");
    expect(posScreen).toContain("t.pos.shortcutHint");
  });

  it("does not bind F12 as a shortcut (browsers open developer tools on it)", () => {
    expect(posScreen).not.toContain('event.key === "F12"');
  });

  it("searches medicines the smart way and ranks the exact brand first", () => {
    // Same rules as the Medicines page and the catalog (2026-12-01):
    // "napa" must offer Napa before Anapain, and Enter adds matches[0].
    expect(posScreen).toContain("medicineMatchesQuery");
    expect(posScreen).toContain("medicineSearchRank");
    expect(posScreen).toContain(".sort(");
    expect(posScreen).not.toContain(
      "m.brand_name.toLowerCase().includes(term)",
    );
  });

  it("offers Browse medicine — the stocked list, tap to add to the cart", () => {
    expect(posScreen).toContain("t.pos.browseMedicine");
    expect(posScreen).toContain('role="dialog"');
    expect(posScreen).toContain("browseMatches");
    expect(posScreen).toContain("addToCart(entry)");
    expect(posScreen).toContain("t.pos.inCart");
    // The list stays open after a tap so the cashier can add several;
    // Enter inside the dialog must not complete the sale.
    expect(posScreen).toContain("t.pos.browseMedicineDone");
    expect(posScreen).toContain('if (e.key === "Enter") e.preventDefault();');
  });

  it("offers Add medicine next to Browse medicine — the catalog, for roles that may add", () => {
    expect(posScreen).toContain('href="/medicines/catalog"');
    expect(posScreen).toContain("t.inventory.addMedicine");
    expect(posScreen).toContain("canAddMedicine");
  });
});
