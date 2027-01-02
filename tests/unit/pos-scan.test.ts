import { describe, expect, it } from "vitest";
import {
  cappedScanQuantity,
  isStripForm,
  scanAddQuantity,
  ScanDuplicateGuard,
} from "@/lib/pos-scan";

describe("scanAddQuantity", () => {
  it("strip mode adds one whole strip (pack_size pieces)", () => {
    expect(
      scanAddQuantity({
        packSize: "10",
        dosageForm: "Tablet",
        mode: "strip",
        pieces: 5,
      }),
    ).toBe(10);
    expect(
      scanAddQuantity({
        packSize: "14 tablets",
        dosageForm: "Capsule",
        mode: "strip",
        pieces: 5,
      }),
    ).toBe(14);
  });

  it("strip mode adds 1 when pack size is unknown or not a strip", () => {
    expect(
      scanAddQuantity({
        packSize: null,
        dosageForm: "Tablet",
        mode: "strip",
        pieces: 5,
      }),
    ).toBe(1);
    expect(
      scanAddQuantity({
        packSize: "100 ml",
        dosageForm: "Syrup",
        mode: "strip",
        pieces: 5,
      }),
    ).toBe(1);
  });

  it("pieces mode adds the set count — 5, 1, 7, any number", () => {
    for (const pieces of [5, 1, 7, 3, 20]) {
      expect(
        scanAddQuantity({
          packSize: "10",
          dosageForm: "Tablet",
          mode: "pieces",
          pieces,
        }),
      ).toBe(pieces);
    }
  });

  it("pieces mode still works when pack size is unknown but form is a strip", () => {
    expect(
      scanAddQuantity({
        packSize: null,
        dosageForm: "Capsule",
        mode: "pieces",
        pieces: 7,
      }),
    ).toBe(7);
  });

  it("non-strip medicines always add 1 unit, even in pieces mode", () => {
    for (const dosageForm of ["Syrup", "Paediatric Drops", "Cream", "Injection"]) {
      expect(
        scanAddQuantity({
          packSize: null,
          dosageForm,
          mode: "pieces",
          pieces: 5,
        }),
      ).toBe(1);
    }
  });

  it("non-strip form with a stray pack_size still adds 1 in both modes", () => {
    for (const dosageForm of ["Syrup", "Eye Drops", "Cream", "Injection", null]) {
      for (const mode of ["strip", "pieces"] as const) {
        expect(
          scanAddQuantity({ packSize: "10", dosageForm, mode, pieces: 5 }),
        ).toBe(1);
      }
    }
  });

  it("bad pieces input falls back to 1", () => {
    for (const pieces of [0, -3, Number.NaN]) {
      expect(
        scanAddQuantity({
          packSize: "10",
          dosageForm: "Tablet",
          mode: "pieces",
          pieces,
        }),
      ).toBe(1);
    }
  });
});

describe("cappedScanQuantity", () => {
  it("caps at stock beyond what is already in the cart", () => {
    expect(cappedScanQuantity(10, 25, 0)).toBe(10);
    expect(cappedScanQuantity(10, 25, 20)).toBe(5);
    expect(cappedScanQuantity(5, 8, 8)).toBe(0);
    expect(cappedScanQuantity(5, 0, 0)).toBe(0);
  });
});

describe("isStripForm", () => {
  it("tablet/capsule/caplet only", () => {
    expect(isStripForm("Tablet")).toBe(true);
    expect(isStripForm("Capsule")).toBe(true);
    expect(isStripForm("Film-coated Tablet")).toBe(true);
    expect(isStripForm("Syrup")).toBe(false);
    expect(isStripForm("Vaginal Tablet")).toBe(false);
    expect(isStripForm(null)).toBe(false);
  });
});

describe("ScanDuplicateGuard", () => {
  const code = "8901234567890";

  it("accepts the first scan, rejects the same box held in frame", () => {
    const guard = new ScanDuplicateGuard();
    expect(guard.tryAccept(code, 0)).toBe(true);
    guard.noteFrame([code], 100);
    expect(guard.tryAccept(code, 200)).toBe(false);
    guard.noteFrame([code], 600);
    expect(guard.tryAccept(code, 900)).toBe(false);
    expect(guard.tryAccept(code, 1500)).toBe(false);
  });

  it("accepts again after the box leaves the frame and returns", () => {
    const guard = new ScanDuplicateGuard();
    expect(guard.tryAccept(code, 0)).toBe(true);
    guard.noteFrame([], 300); // moved away
    guard.noteFrame([], 600);
    expect(guard.tryAccept(code, 900)).toBe(true); // next strip
  });

  it("one blurred frame does not re-arm the same box", () => {
    const guard = new ScanDuplicateGuard();
    expect(guard.tryAccept(code, 0)).toBe(true);
    guard.noteFrame([], 200);
    expect(guard.tryAccept(code, 300)).toBe(false);
    guard.noteFrame([code], 400);
    expect(guard.tryAccept(code, 900)).toBe(false);
  });

  it("accepts again after the cooldown even if never absent", () => {
    const guard = new ScanDuplicateGuard();
    expect(guard.tryAccept(code, 0)).toBe(true);
    guard.noteFrame([code], 1000);
    expect(guard.tryAccept(code, 2000)).toBe(true);
  });

  it("different boxes in frame together each add once", () => {
    const guard = new ScanDuplicateGuard();
    expect(guard.tryAccept(code, 0)).toBe(true);
    expect(guard.tryAccept("4006381333931", 50)).toBe(true);
    guard.noteFrame([code, "4006381333931"], 100);
    expect(guard.tryAccept(code, 200)).toBe(false);
    expect(guard.tryAccept("4006381333931", 200)).toBe(false);
  });

  it("UPC-A and EAN-13 forms of one box are the same scan", () => {
    const guard = new ScanDuplicateGuard();
    expect(guard.tryAccept("012345678905", 0)).toBe(true);
    guard.noteFrame(["0012345678905"], 100);
    expect(guard.tryAccept("0012345678905", 300)).toBe(false);
  });
});
