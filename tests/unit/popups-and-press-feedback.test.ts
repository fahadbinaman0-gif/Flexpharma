import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

const read = (rel: string) =>
  readFileSync(path.resolve(__dirname, "../../", rel), "utf8");

/** Popups for completions + visible press feedback on taps. */
describe("popups and press feedback", () => {
  it("a toast system is mounted in the root layout", () => {
    expect(read("package.json")).toContain('"sonner"');
    const layout = read("src/app/layout.tsx");
    expect(layout).toContain("<Toaster");
    expect(layout).toContain("ToastListener");
    // useSearchParams needs a Suspense boundary (Next.js docs).
    expect(layout).toContain("<Suspense>");
  });

  it("the listener shows the carried popup once, then strips it", () => {
    const listener = read("src/components/layout/toast-listener.tsx");
    expect(listener).toContain('searchParams.get("toast")');
    expect(listener).toContain("order-completed");
    expect(listener).toContain("toast.success");
    expect(listener).toContain("router.replace");
    expect(listener).toContain('rest.delete("toast")');
  });

  it("saves that redirect carry a toast, and the POS sale ends on its invoice", () => {
    const sale = read("src/lib/server/sale-actions.ts");
    // The sale ends on its invoice — the page the counter prints —
    // not the sale page and not the counter; the invoice page's
    // Back to POS is one tap back to the counter. Navigation is
    // client-side with the toast param (a server redirect throw
    // was retried as a lost response, owner 2027-01-01).
    expect(sale).toContain("return { ok: true, saleId: result.saleId };");
    expect(read("src/components/sales/pos-screen.tsx")).toContain(
      "router.push(`/sales/${result.saleId}/invoice?toast=order-completed`)",
    );
    expect(sale).not.toContain('redirectWithToast(`/sales/${data}`');
    expect(sale).not.toContain("`/pos?sale=${data}`");
    const invoicePage = read(
      "src/app/(dashboard)/sales/[id]/invoice/page.tsx",
    );
    expect(invoicePage).toContain('<BackLink href="/pos"');
    expect(invoicePage).toContain("t.sales.backToPos");
    for (const file of [
      "src/lib/server/inventory-actions.ts",
      "src/lib/server/purchase-actions.ts",
      "src/lib/server/expense-actions.ts",
      "src/lib/server/customer-actions.ts",
      "src/lib/server/staff-actions.ts",
      "src/lib/server/return-actions.ts",
      "src/lib/server/branch-actions.ts",
      "src/lib/server/catalog-actions.ts",
    ]) {
      const src = read(file);
      expect(src).toContain("redirectWithToast(");
      // No bare redirect() left in a converted file: a save must
      // never finish silently again.
      expect(src).not.toMatch(/(?<!WithToast)redirect\(/);
    }
  });

  it("forms that stay on the page toast directly on save", () => {
    for (const file of [
      "src/components/settings/account-form.tsx",
      "src/components/settings/change-password-form.tsx",
      "src/components/settings/pharmacy-profile-form.tsx",
      "src/components/staff/module-access-form.tsx",
      "src/components/staff/staff-reset-password-form.tsx",
      "src/components/sales/pos-medicine-edit-dialog.tsx",
    ]) {
      expect(read(file)).toContain("toast.success(t.common.saved)");
    }
  });

  it("every button shrinks on press, and POS medicine rows flash on tap", () => {
    const button = read("src/components/ui/button.tsx");
    expect(button).toContain("active:scale-[0.98]");
    expect(button).toContain("touch-manipulation");
    const pos = read("src/components/sales/pos-screen.tsx");
    // Two row helpers carry the tap flash: the stocked medicineRow
    // (quick results and their same-generic
    // alternatives) and the out-of-stock rows, which open the
    // add-to-stock card on tap instead of adding to the cart.
    const rows = pos.split("active:bg-brand-100").length - 1;
    expect(rows).toBe(2);
    expect(pos).toContain("function medicineRow");
    expect(pos).toContain("function outOfStockRow");
    expect(pos).toContain("medicineRow(entry)");
    expect(pos).toContain("active:scale-[0.99]");
  });
});
