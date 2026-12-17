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
    // Customer-type selector (2026-12-16): Walk-in still needs
    // full payment; Regular needs a picked customer; Due needs a
    // picked customer or valid name/phone/address for a new one.
    expect(posScreen).toContain("switchCustomerMode");
    expect(posScreen).toContain('customerMode === "walkin"');
    expect(posScreen).toContain("dueNewCustomerReady");
    expect(posScreen).toContain("createOrReuseDueCustomerAction");
  });

  it("adds a medicine on Enter — exact barcode first, else first match", () => {
    expect(posScreen).toContain("onSearchKeyDown");
    expect(posScreen).toContain("medicine.barcode");
    expect(posScreen).toContain("addMedicine(matches[0])");
  });

  it("offers / to focus search and Ctrl+Enter to complete the sale", () => {
    expect(posScreen).toContain('event.key === "/"');
    expect(posScreen).toContain("requestSubmit()");
    expect(posScreen).not.toContain("t.pos.shortcutHint");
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

describe("POS polish: buttons and prices look made, not plain", () => {
  it("Browse is the solid primary button, Add medicine the brand outline — both with icons", () => {
    // The page read "ekebare normal" (totally plain) — the two
    // top buttons were both flat secondary (user, 2026-12-04).
    expect(posScreen).toContain('variant="default"');
    expect(posScreen).toContain("<Search aria-hidden=\"true\" />");
    expect(posScreen).toContain("t.pos.browseMedicine");
    expect(posScreen).toContain('variant="outline"');
    expect(posScreen).toContain(
      "border-brand-300 text-brand-700 hover:bg-brand-50 hover:text-brand-800",
    );
    expect(posScreen).toContain("<Plus aria-hidden=\"true\" />");
    expect(posScreen).toContain("t.inventory.addMedicine");
  });

  it("medicine prices stand out in brand colour, and the search card has depth", () => {
    expect(posScreen).toContain(
      "text-sm font-semibold text-brand-700",
    );
    // The search card used to carry its own flat shadow-sm; the
    // shared Card now gives it the diffused digital shadow instead,
    // so no flat shadow override may remain (2026-12-04).
    expect(posScreen).not.toContain('<Card className="shadow-sm">');
  });

  it("today's sales read as a brand pill, and All sales is an outlined button with an icon", () => {
    const posPage = readFileSync(
      path.resolve(__dirname, "../../src/app/(dashboard)/pos/page.tsx"),
      "utf8",
    );
    expect(posPage).toContain("<Badge");
    expect(posPage).toContain(
      "border-brand-200 bg-brand-50 py-1 text-xs font-semibold text-brand-800",
    );
    expect(posPage).toContain("t.pos.todayOne");
    expect(posPage).toContain("t.pos.todayMany");
    expect(posPage).toContain('variant="outline"');
    expect(posPage).toContain("<Receipt aria-hidden=\"true\" />");
    expect(posPage).toContain("t.pos.allSales");
  });
});

describe("POS rows: a dosage-form icon on the left of every medicine", () => {
  it("each row carries a soft brand tile with the form's icon", () => {
    // Tablet → pill, syrup → droplets, injection → syringe… so the
    // counter can tell the kind of medicine at a glance (user,
    // 2026-12-04). The tile is now a column — icon on top, form name
    // underneath (user, 2026-12-04) — so the outer span carries the
    // shrink and the inner tile keeps the soft brand background.
    expect(posScreen).toContain("dosageFormIcon");
    expect(posScreen).toContain(
      'className="flex size-9 items-center justify-center rounded-lg bg-brand-50 text-brand-700"',
    );
    expect(posScreen).toContain("formTile(entry.medicine.dosage_form)");
    expect(posScreen).toContain("formTile(medicine.dosage_form)");
    expect(posScreen).toContain("formTile(entry.dosage_form)");
  });

  it("the search header row wraps on a phone instead of forcing the page wider", () => {
    // User, 2026-12-04: the POS page looked small on his phone —
    // the label plus the two nowrap buttons (~370px min) overflowed
    // the card (~280px inside on a 360px phone), so the document
    // went ~430px wide and the browser scaled everything down.
    // flex-wrap lets the buttons drop below the label instead.
    expect(posScreen).toContain(
      'className="flex flex-wrap items-center justify-between gap-2"',
    );
    expect(posScreen).not.toContain(
      '<div className="flex items-center justify-between gap-2">\n              <Label htmlFor="pos-search"',
    );
  });

  it("the header buttons can stack, and inputs shrink below their default width", () => {
    // The first wrap fix was not enough: the two nowrap buttons
    // together (~300px) still overflowed the card, and the
    // customer name/phone grid (two inputs side by side) forced
    // the page to ~430px on its own — an input's default width is
    // ~20 characters, and without min-w-0 a grid/flex item cannot
    // shrink below it. The button span wraps too, and the shared
    // Input carries min-w-0 so every form in the app can shrink.
    expect(posScreen).toContain('className="flex flex-wrap gap-2"');
    const input = readFileSync(
      path.resolve(__dirname, "../../src/components/ui/input.tsx"),
      "utf8",
    );
    expect(input).toContain("w-full min-w-0");
  });

  it("the not-in-stock rows wrap on a phone instead of going tall", () => {
    // User, 2026-12-04: the "Not in stock" rows were ~250px tall on
    // his phone — the name + generic + maker text got only ~120px
    // because the "Add stock" button (~110px) sat beside it in one
    // flex row, so long names wrapped to 5-6 lines. The row now
    // wraps (flex-wrap) and the text keeps a 180px minimum, so the
    // button drops to its own line on a phone while the text takes
    // the full width — and stays beside the text on a wide screen.
    expect(posScreen).toContain(
      '<li key={entry.id} className="flex flex-wrap items-center gap-1">',
    );
    expect(posScreen).toContain('className="min-w-[180px] flex-1 px-2 py-2"');
    expect(posScreen).toContain('className="ml-auto"');
  });

  it("stocked rows show the company, and the icon carries its form name", () => {
    // User, 2026-12-04: the stocked rows showed no company name,
    // and the icon stood alone with no form name under it — the
    // medicine directory he showed writes the form ("Capsule",
    // "MUPS Tablet") under the icon and the company under the name.
    // The manufacturer is already on MedicineRow, so this is display
    // only: a maker line under the stock line, in the stocked rows
    // and the own 0-stock rows (the catalog rows already show it).
    expect(posScreen).toContain("entry.medicine.manufacturer");
    expect(posScreen).toContain("medicine.manufacturer");
    expect(posScreen).toContain(
      'className="flex w-12 shrink-0 flex-col items-center gap-0.5"',
    );
    expect(posScreen).toContain("line-clamp-2 w-full text-center");
    expect(posScreen).toContain("{dosageForm}");
  });

  it("stocked rows stack their details instead of going tall on a phone", () => {
    // User, 2026-12-04: after the company + form-label change the
    // stocked rows went ~200px tall on his phone — the name got only
    // ~125px because the icon column, the price and the pencil all
    // sat in one row with it, so the name wrapped to 4 lines and the
    // stock + company lines to 2 each. The row now stacks: icon +
    // name + price on the first line, and the stock/batch line and
    // the company line full-width underneath, indented under the
    // name (pl-14 = the 48px icon column + the 8px gap). The same
    // shape is used for the own 0-stock rows.
    expect(posScreen).toContain(
      'className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-2 rounded-xl px-2 py-2 text-left transition-colors hover:bg-brand-50 active:scale-[0.99] active:bg-brand-100 touch-manipulation"',
    );
    expect(posScreen).toContain(
      'className="block w-full pl-14 text-xs text-muted-foreground"',
    );
    expect(posScreen).toContain(
      '<li key={entry.medicine.id} className="flex items-start gap-1">',
    );
  });
});

describe("POS screen (below-cost sale warning)", () => {
  it("warns on a cart line sold below its FEFO batch purchase price", () => {
    // The warning is a red line on the cart row itself, naming the
    // batch purchase price — not a tiny grey hint.
    expect(posScreen).toContain("t.pos.belowCostLine");
    expect(posScreen).toContain("belowCostByMedicine");
    expect(posScreen).toContain("fefoBatch.purchasePrice");
    expect(posScreen).toContain("bg-red-50");
  });

  it("asks for confirmation before completing a below-cost sale, without blocking it", () => {
    // The first submit stops at the confirm panel; "Sell below cost
    // anyway" completes the sale. The confirmation covers only the
    // exact lines shown — a cart or discount change asks again.
    expect(posScreen).toContain("t.pos.belowCostConfirmTitle");
    expect(posScreen).toContain("t.pos.belowCostConfirmNote");
    expect(posScreen).toContain("t.pos.belowCostSellAnyway");
    expect(posScreen).toContain("t.pos.belowCostReview");
    expect(posScreen).toContain("t.pos.belowCostTotalLoss");
    expect(posScreen).toContain("belowCostSignature");
    expect(posScreen).toContain("confirmBelowCostSale");
    // The gate sits in onSubmit, so it covers the button, Ctrl+Enter
    // and the offline queue alike.
    expect(posScreen).toContain(
      "belowCostConfirmed !== belowCostSignature",
    );
  });

  it("judges the price after the sale discount, not the shelf price", () => {
    expect(posScreen).toContain("findBelowCostLines(lines, discount)");
  });
});
