import { describe, expect, it } from "vitest";
import {
  clampVisionQty,
  decideVisionAutoAdd,
  classifyVisionHttpError,
  identificationFromGeminiBody,
  matchVisionMedicine,
  mergeVisionRecount,
  needsVisionRecount,
  parseVisionIdentification,
  type VisionCandidate,
} from "@/lib/vision-scan";

const idn = (over: object = {}) => ({
  brand: "Napa",
  strength: "500 mg",
  generic: "Paracetamol",
  company: "Beximco",
  form: "Tablet",
  pocketsTotalVisible: 10,
  pocketsEmptyOrTorn: 3,
  pocketsUncertain: 0,
  qtyRemaining: 7,
  confidence: 0.95,
  countConfidence: 0.8,
  reasoning: null,
  ...over,
});

const cand = (over: Partial<VisionCandidate>): VisionCandidate => ({
  id: "1",
  brandName: "Napa",
  strength: "500 mg",
  genericName: "Paracetamol",
  manufacturer: "Beximco Pharmaceuticals Ltd",
  dosageForm: "Tablet",
  ...over,
});

describe("parseVisionIdentification", () => {
  it("parses fenced JSON and clamps qty/confidence", () => {
    const r = parseVisionIdentification(
      '```json\n{"brand":"Almex","strength":"400 mg","qty_remaining":2,"confidence":1.4,"count_confidence":0.9}\n```',
    );
    expect(r?.brand).toBe("Almex");
    expect(r?.qtyRemaining).toBe(2);
    expect(r?.confidence).toBe(1);
  });
  it("returns null on garbage", () => {
    expect(parseVisionIdentification("no json")).toBeNull();
  });
  it("extracts from Gemini body", () => {
    const body = {
      candidates: [
        { content: { parts: [{ text: '{"brand":"Voricare","strength":"200 mg","qty_remaining":1}' }] } },
      ],
    };
    expect(identificationFromGeminiBody(body)?.brand).toBe("Voricare");
    expect(identificationFromGeminiBody({})).toBeNull();
  });
});

describe("matchVisionMedicine", () => {
  it("clear match on brand+strength", () => {
    const m = matchVisionMedicine(idn(), [
      cand({}),
      cand({ id: "2", brandName: "Ace", strength: "500 mg" }),
    ]);
    expect(m?.entry.id).toBe("1");
    expect(m?.clear).toBe(true);
  });
  it("strength picks the right strength, unclear when close", () => {
    const m = matchVisionMedicine(idn({ strength: null }), [
      cand({}),
      cand({ id: "2", strength: "250 mg" }),
    ]);
    expect(m?.clear).toBe(false);
    expect(m?.alternatives).toHaveLength(1);
  });
  it("company + generic + form break same-brand ties", () => {
    const m = matchVisionMedicine(idn(), [
      cand({ id: "other", manufacturer: "Square", genericName: "Other", dosageForm: "Syrup" }),
      cand({ id: "right" }),
    ]);
    expect(m?.entry.id).toBe("right");
    expect(m?.clear).toBe(true);
  });
  it("one-letter OCR typo on a longer brand still matches, unclear", () => {
    const m = matchVisionMedicine(idn({ brand: "Almax", strength: "400 mg" }), [
      cand({ brandName: "Almex", strength: "400 mg" }),
    ]);
    expect(m?.entry.brandName).toBe("Almex");
    expect(m?.clear).toBe(false);
  });
  it("no brand match returns null", () => {
    expect(matchVisionMedicine(idn({ brand: "Zzz" }), [cand({})])).toBeNull();
    expect(matchVisionMedicine(idn({ brand: null }), [cand({})])).toBeNull();
  });
});

describe("clampVisionQty / errors", () => {
  it("clamps to remaining stock", () => {
    expect(clampVisionQty(7, 10, 0)).toBe(7);
    expect(clampVisionQty(7, 5, 2)).toBe(3);
    expect(clampVisionQty(7, 2, 2)).toBe(0);
    expect(clampVisionQty(null, 10, 0)).toBe(1);
  });
  it("classifies quota vs setup", () => {
    expect(classifyVisionHttpError(429)).toBe("quota");
    expect(classifyVisionHttpError(403)).toBe("not_configured");
    expect(classifyVisionHttpError(500)).toBe("failed");
  });
});

describe("recount strategy (tested 2027-01-01)", () => {
  it("recounts qty 0, uncertain pockets, low count confidence", () => {
    expect(needsVisionRecount(idn({ qtyRemaining: 0 }))).toBe(true);
    expect(needsVisionRecount(idn({ pocketsUncertain: 1 }))).toBe(true);
    expect(needsVisionRecount(idn({ countConfidence: 0.6 }))).toBe(true);
    expect(needsVisionRecount(idn())).toBe(false);
  });
  it("merge takes recount pockets only for same brand", () => {
    const primary = idn({ brand: "Almex", qtyRemaining: 0 });
    const recount = idn({ brand: "Almex", qtyRemaining: 2, pocketsEmptyOrTorn: 0 });
    expect(mergeVisionRecount(primary, recount).qtyRemaining).toBe(2);
    expect(
      mergeVisionRecount(primary, idn({ brand: "Ace", qtyRemaining: 5 }))
        .qtyRemaining,
    ).toBe(0);
    expect(mergeVisionRecount(primary, null).qtyRemaining).toBe(0);
  });
  it("parses pockets_uncertain", () => {
    const r = parseVisionIdentification(
      '{"brand":"Sinamin","qty_remaining":1,"pockets_uncertain":1}',
    );
    expect(r?.pocketsUncertain).toBe(1);
  });
});

describe("decideVisionAutoAdd (owner 2027-01-01 auto cart add)", () => {
  const decide = (
    idnOver: object = {},
    cands = [cand({})],
    over: object = {},
  ) => {
    const identification = idn({ countConfidence: 0.9, ...idnOver });
    const match = matchVisionMedicine(identification, cands)!;
    return decideVisionAutoAdd({
      idn: identification,
      match,
      requestedQty: 7,
      availableQty: 50,
      inCartQty: 0,
      isStrip: true,
      ...over,
    });
  };
  it("auto-adds high-confidence exact brand+strength, counted covers qty", () => {
    expect(decide()).toEqual({ auto: true, reason: "ok" });
  });
  it("syrup/drop 1 unit auto-adds without pocket counting", () => {
    expect(
      decide(
        { brand: "Amotid", strength: "125 mg/5 ml", form: "Syrup", qtyRemaining: null, countConfidence: 0 },
        [cand({ brandName: "Amotid", strength: "125 mg/5 ml", dosageForm: "Syrup" })],
        { requestedQty: 1, isStrip: false },
      ).auto,
    ).toBe(true);
  });
  it("low confidence confirms", () => {
    expect(decide({ confidence: 0.85 }).reason).toBe("low_confidence");
  });
  it("typo brand / missing strength / wrong unit confirm", () => {
    expect(
      decide({ brand: "Almax", strength: "400 mg" }, [
        cand({ brandName: "Almex", strength: "400 mg" }),
      ]).reason,
    ).toBe("not_exact");
    expect(decide({ strength: null }).reason).toBe("not_exact");
    expect(
      decide({ strength: "500 mcg" }).reason,
    ).toBe("not_exact");
  });
  it("same brand+strength another company is a close alternative", () => {
    expect(
      decide({}, [cand({}), cand({ id: "2", manufacturer: "Square" })])
        .reason,
    ).toBe("close_alternative");
  });
  it("uncertain count / counted less than qty confirm", () => {
    expect(decide({ pocketsUncertain: 1 }).reason).toBe("counted_uncertain");
    expect(decide({ countConfidence: 0.6 }).reason).toBe("counted_uncertain");
    expect(decide({ qtyRemaining: 5 }).reason).toBe("counted_less_than_qty");
  });
  it("out of stock and partial stock never auto-add", () => {
    expect(decide({}, [cand({})], { availableQty: 0 }).reason).toBe(
      "out_of_stock",
    );
    expect(
      decide({}, [cand({})], { availableQty: 10, inCartQty: 5 }).reason,
    ).toBe("partial_stock");
  });
});
