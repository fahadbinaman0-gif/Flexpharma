import { describe, expect, it } from "vitest";
import { dictionaries } from "@/lib/i18n/dictionary";

// Landing copy must mention features that are live in the app
// (strip selling, staff invite, Google sign-in, batch edit/remove).
describe("landing copy matches the current app", () => {
  it("mentions strip selling in EN and BN", () => {
    expect(dictionaries.en.landing.featurePosBody).toContain("strip");
    expect(dictionaries.bn.landing.featurePosBody).toContain("পাতা");
    expect(dictionaries.en.landing.pricingFeaturePos).toContain("strip");
  });

  it("mentions staff invite and Google sign-in", () => {
    expect(dictionaries.en.landing.featureSecurityBody).toContain("Invite staff");
    expect(dictionaries.en.landing.trialStep1Body).toContain("Google");
    expect(dictionaries.bn.landing.trialStep1Body).toContain("Google");
  });

  it("mentions batch fix/remove", () => {
    expect(dictionaries.en.landing.featureStockBody).toContain("remove a batch");
  });
});
