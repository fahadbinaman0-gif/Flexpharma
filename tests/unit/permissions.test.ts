import { describe, expect, it } from "vitest";
import {
  branchBelongsToOrganization,
  canPerform,
  findMembership,
  getActiveMembership,
  hasMembership,
  isOwnerOnly,
  type MembershipLike,
} from "@/lib/server/permissions";

const ownerMembership: MembershipLike = {
  organization_id: "org-1",
  role: "owner",
  status: "active",
};
const managerMembership: MembershipLike = {
  organization_id: "org-1",
  role: "manager",
  status: "active",
};
const staffMembership: MembershipLike = {
  organization_id: "org-1",
  role: "staff",
  status: "active",
};
const otherOrgMembership: MembershipLike = {
  organization_id: "org-2",
  role: "owner",
  status: "active",
};

describe("role permissions (Phase 0 matrix)", () => {
  it("owner can do everything, including settings and staff", () => {
    expect(canPerform("owner", "settings.manage")).toBe(true);
    expect(canPerform("owner", "staff.manage")).toBe(true);
    expect(canPerform("owner", "reports.viewAll")).toBe(true);
    expect(canPerform("owner", "pos.sell")).toBe(true);
  });

  it("manager can run daily operations but not settings or staff", () => {
    expect(canPerform("manager", "pos.sell")).toBe(true);
    expect(canPerform("manager", "purchases.manage")).toBe(true);
    expect(canPerform("manager", "reports.view")).toBe(true);
    expect(canPerform("manager", "settings.manage")).toBe(false);
    expect(canPerform("manager", "staff.manage")).toBe(false);
    expect(canPerform("manager", "reports.viewAll")).toBe(false);
  });

  it("staff can only sell at POS", () => {
    expect(canPerform("staff", "pos.sell")).toBe(true);
    expect(canPerform("staff", "medicines.manage")).toBe(false);
    expect(canPerform("staff", "reports.view")).toBe(false);
    expect(canPerform("staff", "settings.manage")).toBe(false);
  });

  it("no role means no permissions", () => {
    expect(canPerform(null, "pos.sell")).toBe(false);
    expect(canPerform(undefined, "pos.sell")).toBe(false);
  });

  it("settings / staff / subscription are owner-only", () => {
    expect(isOwnerOnly("settings.manage")).toBe(true);
    expect(isOwnerOnly("staff.manage")).toBe(true);
    expect(isOwnerOnly("pos.sell")).toBe(false);
  });

  it("cost and margin are owner-only (Feature 8)", () => {
    expect(canPerform("owner", "cost.view")).toBe(true);
    expect(canPerform("manager", "cost.view")).toBe(false);
    expect(canPerform("staff", "cost.view")).toBe(false);
    expect(canPerform(null, "cost.view")).toBe(false);
    expect(isOwnerOnly("cost.view")).toBe(true);
  });
});

describe("membership resolution (never trust the browser's organization_id)", () => {
  const memberships = [ownerMembership, otherOrgMembership];

  it("finds the membership for the user's own organization", () => {
    expect(findMembership(memberships, "org-1")).toEqual(ownerMembership);
  });

  it("returns null for an organization the user does not belong to", () => {
    expect(findMembership(memberships, "org-999")).toBeNull();
  });

  it("ignores disabled memberships", () => {
    const disabled: MembershipLike = {
      organization_id: "org-3",
      role: "owner",
      status: "disabled",
    };
    expect(findMembership([disabled], "org-3")).toBeNull();
  });

  it("getActiveMembership returns the user's pharmacy membership", () => {
    expect(getActiveMembership(memberships)).toEqual(ownerMembership);
    expect(getActiveMembership([])).toBeNull();
  });
});

describe("duplicate membership prevention", () => {
  it("detects an existing membership so onboarding does not duplicate it", () => {
    expect(hasMembership([ownerMembership], "org-1")).toBe(true);
    expect(hasMembership([managerMembership], "org-2")).toBe(false);
    expect(hasMembership([staffMembership], "org-1")).toBe(true);
  });
});

describe("branch ownership", () => {
  it("accepts a branch of the user's organization and rejects others", () => {
    expect(branchBelongsToOrganization("org-1", "org-1")).toBe(true);
    expect(branchBelongsToOrganization("org-2", "org-1")).toBe(false);
  });
});
