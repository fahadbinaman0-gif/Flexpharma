import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  evaluateOnboardingChecklist,
  ONBOARDING_STEP_DEFS,
  type OnboardingChecklistInput,
} from "@/lib/onboarding";

/**
 * Onboarding checklist (PharmaTrack-inspired, adapted to Flexpharma):
 * four first-time steps, each checked off automatically from real
 * data, and the whole card disappears once every step is done — an
 * established pharmacy with products, stock and sales must never
 * see it and must never be nagged.
 */

const brandNew: OnboardingChecklistInput = {
  role: "owner",
  profileComplete: false,
  medicineCount: 0,
  sellableBatches: 0,
  saleCount: 0,
};

const established: OnboardingChecklistInput = {
  role: "owner",
  profileComplete: true,
  medicineCount: 48,
  sellableBatches: 120,
  saleCount: 312,
};

describe("evaluateOnboardingChecklist", () => {
  it("a brand-new pharmacy has all four steps undone and sees the checklist", () => {
    const result = evaluateOnboardingChecklist(brandNew);
    expect(result.steps.map((step) => step.id)).toEqual([
      "profile",
      "medicines",
      "stock",
      "sale",
    ]);
    expect(result.steps.every((step) => !step.done)).toBe(true);
    expect(result.doneCount).toBe(0);
    expect(result.totalCount).toBe(4);
    expect(result.allDone).toBe(false);
    expect(result.show).toBe(true);
  });

  it("a manager sees the checklist too — they share the owner dashboard overview", () => {
    expect(
      evaluateOnboardingChecklist({ ...brandNew, role: "manager" }).show,
    ).toBe(true);
  });

  it("staff never see the checklist — they cannot act on its steps", () => {
    expect(
      evaluateOnboardingChecklist({ ...brandNew, role: "staff" }).show,
    ).toBe(false);
  });

  it("no role means no checklist", () => {
    expect(
      evaluateOnboardingChecklist({ ...brandNew, role: null }).show,
    ).toBe(false);
  });

  it("each step completes from its own real-data rule", () => {
    expect(
      evaluateOnboardingChecklist({ ...brandNew, profileComplete: true })
        .steps,
    ).toMatchObject([
      { id: "profile", done: true },
      { id: "medicines", done: false },
      { id: "stock", done: false },
      { id: "sale", done: false },
    ]);
    expect(
      evaluateOnboardingChecklist({ ...brandNew, medicineCount: 1 }).steps,
    ).toMatchObject([
      { id: "profile", done: false },
      { id: "medicines", done: true },
      { id: "stock", done: false },
      { id: "sale", done: false },
    ]);
    expect(
      evaluateOnboardingChecklist({ ...brandNew, sellableBatches: 1 })
        .steps,
    ).toMatchObject([
      { id: "profile", done: false },
      { id: "medicines", done: false },
      { id: "stock", done: true },
      { id: "sale", done: false },
    ]);
    expect(
      evaluateOnboardingChecklist({ ...brandNew, saleCount: 1 }).steps,
    ).toMatchObject([
      { id: "profile", done: false },
      { id: "medicines", done: false },
      { id: "stock", done: false },
      { id: "sale", done: true },
    ]);
  });

  it("medicines without sellable stock leave the stock step undone (expired / zero-quantity batches do not count)", () => {
    const result = evaluateOnboardingChecklist({
      ...brandNew,
      medicineCount: 5,
      sellableBatches: 0,
    });
    expect(result.steps[1]).toMatchObject({ id: "medicines", done: true });
    expect(result.steps[2]).toMatchObject({ id: "stock", done: false });
    expect(result.show).toBe(true);
  });

  it("one step left keeps the checklist visible", () => {
    const result = evaluateOnboardingChecklist({
      role: "owner",
      profileComplete: true,
      medicineCount: 12,
      sellableBatches: 9,
      saleCount: 0,
    });
    expect(result.doneCount).toBe(3);
    expect(result.allDone).toBe(false);
    expect(result.show).toBe(true);
  });

  it("an established pharmacy has every step done and never sees the checklist", () => {
    const result = evaluateOnboardingChecklist(established);
    expect(result.steps.every((step) => step.done)).toBe(true);
    expect(result.doneCount).toBe(4);
    expect(result.allDone).toBe(true);
    expect(result.show).toBe(false);
  });

  it("an established pharmacy under a manager also never sees it", () => {
    expect(
      evaluateOnboardingChecklist({ ...established, role: "manager" })
        .show,
    ).toBe(false);
  });

  it("every step has a positive time estimate and a real in-app destination", () => {
    expect(ONBOARDING_STEP_DEFS).toHaveLength(4);
    for (const step of ONBOARDING_STEP_DEFS) {
      expect(step.minutes).toBeGreaterThan(0);
      expect(step.href.startsWith("/")).toBe(true);
    }
    expect(
      ONBOARDING_STEP_DEFS.map((step) => [step.id, step.href]),
    ).toEqual([
      ["profile", "/settings/profile"],
      ["medicines", "/medicines"],
      ["stock", "/medicines"],
      ["sale", "/pos"],
    ]);
  });
});

describe("dashboard wiring", () => {
  const dashboardPage = readFileSync(
    path.resolve(__dirname, "../../src/app/(dashboard)/dashboard/page.tsx"),
    "utf8",
  );
  const checklistComponent = readFileSync(
    path.resolve(
      __dirname,
      "../../src/components/dashboard/onboarding-checklist.tsx",
    ),
    "utf8",
  );

  it("the dashboard renders the checklist only when it should show", () => {
    expect(dashboardPage).toContain("evaluateOnboardingChecklist({");
    expect(dashboardPage).toContain("{checklist?.show && (");
    expect(dashboardPage).toContain("<OnboardingChecklist");
  });

  it("sellable stock comes from the stock summary's in-stock + low-stock buckets (expired and zero-quantity batches excluded)", () => {
    expect(dashboardPage).toContain(
      "stockSummary.in_stock + stockSummary.low_stock",
    );
  });

  it("the sale step counts any sale row, and the setup state is loaded for the reporting roles", () => {
    expect(dashboardPage).toContain("saleCount = sales.length;");
    expect(dashboardPage).toContain("getOnboardingSetupState()");
  });

  it("the checklist never renders for staff — it is built only in the reports branch", () => {
    expect(dashboardPage).toContain(
      "canViewReports && onboardingSetup",
    );
  });

  it("the old one-line no-data hint is replaced by the checklist for owners/managers", () => {
    expect(dashboardPage).toContain(
      "{!hasData && !checklist?.show && (",
    );
  });

  it("the checklist component links undone steps to their page and shows a progress bar", () => {
    expect(checklistComponent).toContain('href={step.href}');
    expect(checklistComponent).toContain('role="progressbar"');
    expect(checklistComponent).toContain("bg-brand-500");
  });
});
