import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const page = readFileSync(
  "src/app/(dashboard)/dashboard/page.tsx",
  "utf8",
);
const kpi = readFileSync("src/components/dashboard/kpi-card.tsx", "utf8");

describe("dashboard professional (owner 2026-12-21)", () => {
  it("KPI cards are compact 2-up on phone", () => {
    expect(page).toContain('"grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3"');
    expect(kpi).toContain("p-4 pb-1.5 sm:p-6 sm:pb-2");
  });
  it("quick actions and subscription chip", () => {
    expect(page).toContain('href="/pos"');
    expect(page).toContain('href="/medicines/new"');
    expect(page).toContain('href="/settings/subscription"');
    expect(page).toContain("planDaysLeft");
  });
  it("dues alert links to debtors, expiry batch shortened", () => {
    expect(page).toContain('href="/debtors"');
    expect(page).toContain("shortBatchNo(row.batch_no)");
  });
  it("cost gating unchanged", () => {
    expect(page).toContain("canViewCost ? (");
    expect(page).toContain('canPerformForOrg(membership.organization_id, role, "cost.view")');
  });
});
