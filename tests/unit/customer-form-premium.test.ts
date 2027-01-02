import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

const read = (rel: string) =>
  readFileSync(path.resolve(__dirname, "../..", rel), "utf8");

describe("Customer form neutral professional design (owner, 2027-01-01)", () => {
  it("radio type cards, behaviour unchanged", () => {
    const form = read("src/components/customers/customer-form.tsx");
    expect(form).toContain("updateCustomerAction");
    expect(form).toContain("createCustomerAction");
    expect(form).toContain('setValue("customerType"');
    expect(form).toContain('role="radiogroup"');
    expect(form).toContain("aria-checked");
    expect(form).toContain("stickySaveBarClass");
  });

  it("no rainbow tiles or gradient hero; one teal accent", () => {
    const form = read("src/components/customers/customer-form.tsx");
    expect(form).not.toContain("bg-gradient-to-br");
    expect(form).not.toContain("violet");
    expect(form).not.toContain("amber");
    expect(form).toContain("bg-teal-700");
    expect(form).toContain("+88");
    expect(form).toContain("p.optional");
  });

  it("dark mode flips (no white card, invisible text)", () => {
    const form = read("src/components/customers/customer-form.tsx");
    expect(form).toContain("dark:bg-slate-900");
    expect(form).toContain("dark:bg-white/5");
    expect(form).toContain("dark:text-white");
    expect(form).toContain("min-w-0");
  });
});
