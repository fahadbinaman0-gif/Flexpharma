import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  DEFAULT_INVOICE_SETTINGS,
  invoiceContactLine,
  invoicePhoneWithCountryCode,
  resolveInvoiceSettings,
} from "@/lib/invoice-settings";

/**
 * Invoice settings (Settings → Invoice, user 2026-12-04): the Owner
 * chooses which lines appear on the invoice, on screen and on the
 * PDF. The pharmacy name is always shown. Defaults match the invoice
 * the user already had — proprietor and email off, the rest on.
 */
const read = (rel: string) =>
  readFileSync(path.resolve(__dirname, "../../", rel), "utf8");

describe("invoice settings", () => {
  it("defaults to the invoice the user already has: proprietor and email off, the rest on", () => {
    expect(DEFAULT_INVOICE_SETTINGS).toEqual({
      show_address: true,
      show_branch: true,
      show_phone: true,
      show_drug_license: true,
      show_proprietor: false,
      show_email: false,
      show_qr: true,
    });
    expect(resolveInvoiceSettings(null)).toEqual(DEFAULT_INVOICE_SETTINGS);
    expect(resolveInvoiceSettings({})).toEqual(DEFAULT_INVOICE_SETTINGS);
  });

  it("merges a stored partial value over the defaults and ignores junk", () => {
    expect(
      resolveInvoiceSettings({ show_proprietor: true, show_qr: false }),
    ).toEqual({
      ...DEFAULT_INVOICE_SETTINGS,
      show_proprietor: true,
      show_qr: false,
    });
    expect(
      resolveInvoiceSettings({
        show_email: "yes",
        show_phone: 1,
        unknown_key: true,
      }),
    ).toEqual(DEFAULT_INVOICE_SETTINGS);
    expect(resolveInvoiceSettings([true])).toEqual(DEFAULT_INVOICE_SETTINGS);
  });

  it("old stored settings without show_branch default branch on", () => {
    // Owner, 2026-12-31: branch name got its own switch; existing
    // pharmacies keep seeing it until they switch it off.
    expect(
      resolveInvoiceSettings({ show_address: true, show_phone: true })
        .show_branch,
    ).toBe(true);
    expect(resolveInvoiceSettings({ show_branch: false }).show_branch).toBe(
      false,
    );
  });

  it("branch and mobile switches work independently on the contact line", () => {
    const base = {
      branchName: "Flexpharma Medicine",
      pharmacyName: "Flexpharma Medicine Corner",
      phone: "01862685903",
      mobileLabel: "Mobile",
    };
    expect(
      invoiceContactLine({
        ...base,
        settings: { show_branch: true, show_phone: true },
      }),
    ).toBe("Flexpharma Medicine · Mobile: +88 01862685903");
    expect(
      invoiceContactLine({
        ...base,
        settings: { show_branch: false, show_phone: true },
      }),
    ).toBe("Mobile: +88 01862685903");
    expect(
      invoiceContactLine({
        ...base,
        settings: { show_branch: true, show_phone: false },
      }),
    ).toBe("Flexpharma Medicine");
    expect(
      invoiceContactLine({
        ...base,
        settings: { show_branch: false, show_phone: false },
      }),
    ).toBe("");
    // Branch named like the pharmacy never repeats.
    expect(
      invoiceContactLine({
        ...base,
        branchName: "Flexpharma Medicine Corner",
        settings: { show_branch: true, show_phone: true },
      }),
    ).toBe("Mobile: +88 01862685903");
  });

  it("pharmacy mobile carries +88, idempotently", () => {
    expect(invoicePhoneWithCountryCode("01862685903")).toBe(
      "+88 01862685903",
    );
    expect(invoicePhoneWithCountryCode("+88 01862685903")).toBe(
      "+88 01862685903",
    );
    expect(invoicePhoneWithCountryCode("+8801862685903")).toBe(
      "+88 01862685903",
    );
    expect(invoicePhoneWithCountryCode("8801862685903")).toBe(
      "+88 01862685903",
    );
    expect(invoicePhoneWithCountryCode("")).toBe("");
    expect(invoicePhoneWithCountryCode(null)).toBe("");
    expect(invoicePhoneWithCountryCode(undefined)).toBe("");
  });

  it("migration 0040 adds the invoice_settings column", () => {
    const migration = read("supabase/migrations/0040_invoice_settings.sql");
    expect(migration).toContain("invoice_settings jsonb");
    expect(migration).toContain("alter table public.organizations");
  });

  it("the settings action saves the seven switches as one JSONB value", () => {
    const actions = read("src/lib/server/settings-actions.ts");
    expect(actions).toContain("updateInvoiceSettingsAction");
    expect(actions).toContain("invoice_settings: parsed.data");
    const schema = read("src/lib/validation/settings.ts");
    expect(schema).toContain("invoiceSettingsSchema");
    expect(schema).toContain("show_proprietor: z.boolean()");
    expect(schema).toContain("show_qr: z.boolean()");
    expect(schema).toContain("show_branch: z.boolean()");
    expect(actions).toContain('formData.get("show_branch")');
  });

  it("the Settings hub links to an Invoice page with seven toggles and a preview", () => {
    const hub = read("src/components/settings/settings-hub.tsx");
    expect(hub).toContain('"/settings/invoice"');
    expect(hub).toContain("t.pages.settings.invoiceTitle");
    const page = read("src/app/(dashboard)/settings/invoice/page.tsx");
    expect(page).toContain("InvoiceSettingsForm");
    expect(page).toContain(
      "resolveInvoiceSettings(organization.invoice_settings)",
    );
    const form = read("src/components/settings/invoice-settings-form.tsx");
    for (const key of [
      "show_address",
      "show_branch",
      "show_phone",
      "show_drug_license",
      "show_proprietor",
      "show_email",
      "show_qr",
    ]) {
      expect(form).toContain(`key: "${key}"`);
    }
    expect(form).toContain("t.invoiceSettings.previewTitle");
    expect(form).toContain("updateInvoiceSettingsAction(formData)");
  });

  it("both invoice renderings read the settings", () => {
    const view = read("src/components/sales/invoice-view.tsx");
    expect(view).toContain("settings: InvoiceSettings");
    expect(view).toContain("settings.show_proprietor");
    expect(view).toContain("invoiceContactLine({");
    expect(view).toContain("settings.show_qr");
    const pdf = read("src/lib/invoice-pdf.ts");
    expect(pdf).toContain("settings: InvoiceSettings");
    expect(pdf).toContain("settings.show_proprietor");
    expect(pdf).toContain("settings.show_email");
    expect(pdf).toContain("invoiceContactLine({");
    const route = read("src/app/i/[id]/route.ts");
    expect(route).toContain("invoice_settings");
    expect(route).toContain("resolveInvoiceSettings(org.invoice_settings)");
  });
});
