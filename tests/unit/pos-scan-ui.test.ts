import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const pos = readFileSync("src/components/sales/pos-screen.tsx", "utf8");
const vision = readFileSync(
  "src/components/sales/medicine-vision-dialog.tsx",
  "utf8",
);
const barcode = readFileSync(
  "src/components/barcode/barcode-scanner-dialog.tsx",
  "utf8",
);
const qtyMode = readFileSync(
  "src/components/sales/scan-qty-mode.tsx",
  "utf8",
);
const dictionary = readFileSync("src/lib/i18n/dictionary.ts", "utf8");
const scanIcons = readFileSync(
  "src/components/sales/scan-icons.tsx",
  "utf8",
);

describe("POS scan UI (owner 2027-01-01)", () => {
  it("barcode inside search box right, photo button outside beside it", () => {
    expect(pos).toContain('className="h-14 rounded-2xl pl-10 pr-14');
    expect(pos).toContain("absolute right-1.5 top-1/2");
    expect(pos).toContain("size-[52px] shrink-0");
    expect(pos).toContain("placeholder={t.pos.searchPlaceholder}");
    expect(dictionary).toContain('searchPlaceholder: "Search medicine…"');
    expect(dictionary).toContain('searchPlaceholder: "ঔষধ খুঁজুন…"');
    expect(pos).toContain("setScanOpen(true)");
    expect(pos).toContain("setVisionOpen(true)");
  });

  it("photo scan shares Strip/Pieces mode with barcode scan", () => {
    expect(pos).toContain("scanMode={scanMode}");
    expect(pos).toContain("<ScanQtyModeControl");
    expect(vision).toContain("<ScanQtyModeControl");
    expect(vision).toContain("scanAddQuantity({");
    expect(vision).toContain("setQty(modeQtyFor(entry))");
  });

  it("premium scan polish: segmented pill, frame corners, feedback pill", () => {
    expect(qtyMode).toContain("from-brand-950 to-brand-700");
    expect(qtyMode).toContain("h-12");
    expect(barcode).toContain("animate-pulse");
    expect(barcode).toContain("rounded-full");
    expect(vision).toContain("FrameCorners");
    expect(vision).toContain("h-14");
  });

  it("photo section: guide, torch, focus, steps, fallbacks", () => {
    expect(vision).toContain("visionGuide");
    expect(vision).toContain("toggleTorch");
    expect(vision).toContain("tapToFocus");
    expect(vision).toContain("visionStepCount");
    expect(vision).toContain("visionLowConfidence");
    expect(vision).toContain("onUseBarcode");
    expect(pos).toContain("onUseBarcode={() => {");
  });

  it("strip/pieces only for strip forms; others confirm at 1 unit", () => {
    expect(vision).toContain("isStripForm(confirmEntry.medicine.dosage_form)");
    expect(vision).toContain("visionQtyUnit");
    expect(barcode).toContain("scanUnitOnly");
  });

  it("scan icons say what they do: bars in corners, professional outline camera", () => {
    expect(scanIcons).toContain("BarcodeScanIcon");
    expect(scanIcons).toContain("MedicinePhotoIcon");
    expect(pos).toContain("<MedicinePhotoIcon");
    expect(pos).toContain("BarcodeScanIcon as ScanBarcode");
    expect(vision).toContain("<MedicinePhotoIcon");
    expect(barcode).toContain("BarcodeScanIcon as ScanBarcode");
  });

  it("camera stream re-attaches after retake remount", () => {
    expect(vision).toContain("video.srcObject !== stream");
    expect(vision).toContain("video.play()");
  });
});
