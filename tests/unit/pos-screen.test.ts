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
    // One-step due sale (2026-12-19): details ride with the sale,
    // no separate customer-save round trip from the counter.
    expect(posScreen).not.toContain("createOrReuseDueCustomerAction");
    expect(posScreen).toContain("dueCustomerName");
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
      "text-[11px] font-bold text-brand-800",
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
      'className="flex size-7 items-center justify-center rounded-lg bg-brand-50 text-brand-700"',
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

  it("catalog rows are compact one-name-line rows (owner 2026-12-19)", () => {
    expect(posScreen).toContain(
      'className="flex min-h-[64px] items-center gap-1.5 px-1 py-1.5"',
    );
    expect(posScreen).toContain('className="ml-auto h-8 shrink-0 px-2 text-xs"');
    expect(posScreen).not.toContain('className="min-w-[180px] flex-1 px-2 py-2"');
  });

  it("rows keep company truncated; icon carries tiny form name", () => {
    // Owner 2026-12-19: compact rows, company name stays (truncated
    // in the one short line), batch number dropped from the row.
    expect(posScreen).toContain("entry.medicine.manufacturer");
    expect(posScreen).toContain("medicine.manufacturer");
    // Owner 2026-12-20: short form label ("Drops", not "Paedia…"),
    // slightly wider tile, label may wrap two lines.
    expect(posScreen).toContain(
      'className="flex w-11 shrink-0 flex-col items-center gap-0.5"',
    );
    expect(posScreen).toContain(
      'className="line-clamp-2 w-full break-words text-center text-[9px] leading-[1.05] text-muted-foreground"',
    );
    expect(posScreen).toContain("shortDosageFormLabel(dosageForm)");
    expect(posScreen).toContain("expLine(entry)");
    expect(posScreen).toContain("t.pos.expLine");
  });

  it("stocked rows are compact: name + one short line, ~64px", () => {
    expect(posScreen).toContain(
      'className="flex min-h-[64px] min-w-0 flex-1 items-center gap-1 rounded-xl border border-transparent px-1 py-1 text-left',
    );
    expect(posScreen).toContain(
      'className="text-sm font-semibold"',
    );
    expect(posScreen).toContain(
      '<li key={entry.medicine.id} className="flex items-center gap-0.5">',
    );
    expect(posScreen).not.toContain("pl-16 text-xs");
  });
});

describe("POS screen (below-cost sale warning)", () => {
  it("warns on a cart line sold below its FEFO batch purchase price", () => {
    // The warning is a red line on the cart row itself, naming the
    // batch purchase price — not a tiny grey hint. Judged per
    // price tier (Area C2), not only the FEFO batch.
    expect(posScreen).toContain("t.pos.belowCostLine");
    expect(posScreen).toContain("belowCostByMedicine");
    expect(posScreen).toContain("belowCostInputForTiers");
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
