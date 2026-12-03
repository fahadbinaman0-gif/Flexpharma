import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * Static guard for the logo blue-teal re-theme (2026-12-02): the whole
 * app follows the Flexpharma logo mark — deep blue primary, bright
 * teal-cyan mids — instead of the old pharmacy green. The brand scale
 * lives in one place (globals.css @theme) and drives every brand-*
 * class, so changing the scale re-themes buttons, links, sidebar,
 * hero bands and charts together. The remaining greens are data
 * semantics, not brand: the expiry report's lime "watch" step on its
 * red→lime severity ramp, and the amber/red/purple chart segments.
 */
const globalsCss = readFileSync(
  path.resolve(__dirname, "../../src/app/globals.css"),
  "utf8",
);
const landingPage = readFileSync(
  path.resolve(__dirname, "../../src/app/(public)/page.tsx"),
  "utf8",
);
const adminPage = readFileSync(
  path.resolve(__dirname, "../../src/app/(admin)/admin/page.tsx"),
  "utf8",
);
const salesChart = readFileSync(
  path.resolve(__dirname, "../../src/components/dashboard/sales-chart.tsx"),
  "utf8",
);
const stockDonut = readFileSync(
  path.resolve(__dirname, "../../src/components/dashboard/stock-donut.tsx"),
  "utf8",
);

describe("Brand theme — logo blue-teal", () => {
  it("defines the blue-teal brand scale from the logo", () => {
    expect(globalsCss).toContain("--color-brand-700: #0d628f;");
    expect(globalsCss).toContain("--color-brand-600: #0f76ac;");
    expect(globalsCss).toContain("--color-brand-500: #2290c2;");
    expect(globalsCss).toContain("--color-brand-950: #0a2b43;");
    expect(globalsCss).toContain("--color-primary: #0d628f;");
    expect(globalsCss).toContain("--color-ring: #0d628f;");
  });

  it("has no old pharmacy-green brand values left", () => {
    for (const old of [
      "#0f6a45",
      "#157a52",
      "#2c8765",
      "#0b4530",
      "#eef7f2",
      "#0a1f14",
      "#062a1d",
    ]) {
      expect(globalsCss).not.toContain(old);
    }
    expect(landingPage).not.toContain("#0a1f14");
    expect(adminPage).not.toContain("#0a1f14");
  });

  it("keeps white text on brand-700 accessible (WCAG AA)", () => {
    const luminance = (hex: string) => {
      const [r, g, b] = [1, 3, 5].map((i) => {
        const c = parseInt(hex.slice(i, i + 2), 16) / 255;
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const ratio =
      (1.05) / (luminance("#0d628f") + 0.05);
    expect(ratio).toBeGreaterThanOrEqual(4.5);
  });

  it("paints the dark hero bands with the brand token", () => {
    expect(landingPage).toContain("bg-brand-950");
    expect(adminPage).toContain("bg-brand-950");
    expect(landingPage).toContain("text-brand-300");
    expect(adminPage).toContain("text-brand-100/80");
  });

  it("colours the charts with the brand scale", () => {
    expect(salesChart).toContain('stroke="#0f76ac"');
    expect(salesChart).toContain('stopColor="#0f76ac"');
    expect(stockDonut).toContain('color: "#2290c2"');
  });

  it("uses brand blue for the in-stock badge, KPI trend and saved notes", () => {
    const inventoryPage = readFileSync(
      path.resolve(
        __dirname,
        "../../src/app/(dashboard)/inventory/page.tsx",
      ),
      "utf8",
    );
    const kpiCard = readFileSync(
      path.resolve(
        __dirname,
        "../../src/components/dashboard/kpi-card.tsx",
      ),
      "utf8",
    );
    const accountForm = readFileSync(
      path.resolve(
        __dirname,
        "../../src/components/settings/account-form.tsx",
      ),
      "utf8",
    );
    expect(inventoryPage).toContain(
      'in_stock: "bg-brand-100 text-brand-800"',
    );
    expect(inventoryPage).not.toContain("emerald");
    expect(kpiCard).toContain('"bg-brand-50 text-brand-700"');
    expect(kpiCard).not.toContain("emerald");
    expect(accountForm).toContain('className="text-sm text-brand-700"');
    expect(accountForm).not.toContain("green-700");
  });
});
