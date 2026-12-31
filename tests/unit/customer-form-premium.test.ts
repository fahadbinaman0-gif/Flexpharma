import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

const read = (rel: string) =>
  readFileSync(path.resolve(__dirname, "../..", rel), "utf8");

describe("Customer form premium boxes (owner, 2026-12-30)", () => {
  it("icon-tile boxes + segmented type, behaviour unchanged", () => {
    const form = read("src/components/customers/customer-form.tsx");
    expect(form).toContain("updateCustomerAction");
    expect(form).toContain("createCustomerAction");
    expect(form).toContain('setValue("customerType"');
    expect(form).toContain("aria-pressed");
    expect(form).toContain("stickySaveBarClass");
  });

  it("dark mode flips (no white card, invisible text)", () => {
    const form = read("src/components/customers/customer-form.tsx");
    expect(form).toContain("dark:from-slate-900");
    expect(form).toContain("dark:bg-white/5");
    expect(form).toContain("dark:text-white");
    expect(form).toContain("min-w-0");
    expect(form).not.toContain("bg-[linear-gradient(160deg,#ffffff");
  });
});
