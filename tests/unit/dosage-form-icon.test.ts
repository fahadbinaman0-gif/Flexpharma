import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  CapsuleIcon,
  CreamJarIcon,
  DropletIcon,
  dosageFormIcon,
  EyeIcon,
  InhalerIcon,
  PackageIcon,
  SprayCanIcon,
  SyringeIcon,
  SyrupBottleIcon,
  TabletIcon,
} from "@/components/directory/dosage-form-icon";

/**
 * Dosage-form icons (user, 2026-12-04 — "Icon gulo erokom koro"):
 * colourful solid icons like the medicine directory he showed —
 * red-and-blue capsule, syrup bottle, syringe with an orange
 * plunger, green inhaler — instead of thin single-colour line icons.
 */
describe("dosageFormIcon mapping", () => {
  it("maps the forms from the reference screenshots", () => {
    expect(dosageFormIcon("Capsule")).toBe(CapsuleIcon);
    expect(dosageFormIcon("Dry powder inhalation capsule")).toBe(
      CapsuleIcon,
    );
    expect(dosageFormIcon("MUPS Tablet")).toBe(TabletIcon);
    expect(dosageFormIcon("Syrup")).toBe(SyrupBottleIcon);
    expect(dosageFormIcon("Paediatric Drops")).toBe(DropletIcon);
    expect(dosageFormIcon("Injection")).toBe(SyringeIcon);
    expect(dosageFormIcon("PFS")).toBe(SyringeIcon);
    expect(dosageFormIcon("HFA Inhaler")).toBe(InhalerIcon);
    expect(dosageFormIcon("Metered Dose Inhaler")).toBe(InhalerIcon);
    expect(dosageFormIcon("Nasal Spray")).toBe(SprayCanIcon);
    expect(dosageFormIcon("Eye Ointment")).toBe(EyeIcon);
    expect(dosageFormIcon("Skin Cream")).toBe(CreamJarIcon);
  });

  it("falls back to the package for an unknown form", () => {
    expect(dosageFormIcon("Unknown Form")).toBe(PackageIcon);
    expect(dosageFormIcon(null)).toBe(PackageIcon);
  });

  it("drops win over eye for eye drops", () => {
    expect(dosageFormIcon("Eye Drops")).toBe(DropletIcon);
  });
});

describe("dosage-form icons are colourful, not line icons", () => {
  it("carries the reference colours in the SVG", () => {
    const markup = (icon: typeof CapsuleIcon) =>
      renderToStaticMarkup(createElement(icon, { className: "size-5" }));
    expect(markup(CapsuleIcon)).toContain("#E53935");
    expect(markup(CapsuleIcon)).toContain("#1E88E5");
    expect(markup(SyrupBottleIcon)).toContain("#E65100");
    expect(markup(SyringeIcon)).toContain("#F57C00");
    expect(markup(InhalerIcon)).toContain("#43A047");
    expect(markup(DropletIcon)).toContain("#2196F3");
    expect(markup(TabletIcon)).toContain("#90CAF9");
  });

  it("renders a 24x24 svg that takes the caller's size class", () => {
    const html = renderToStaticMarkup(
      createElement(CapsuleIcon, { className: "size-5" }),
    );
    expect(html).toContain("<svg");
    expect(html).toContain('viewBox="0 0 24 24"');
    expect(html).toContain('class="size-5"');
  });
});
