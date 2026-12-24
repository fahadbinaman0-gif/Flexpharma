import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
const read=(p:string)=>readFileSync(path.resolve(__dirname,"../../",p),"utf8");
describe("Auth premium compact (owner 2026-12-23)",()=>{
  it("register and login share premium card, inputs, gradient button",()=>{
    for(const f of ["src/app/(auth)/register/page.tsx","src/app/(auth)/login/page.tsx"]){
      const s=read(f);
      expect(s).toContain("rounded-[1.75rem]");
      expect(s).toContain("h-11 rounded-xl");
      expect(s).toContain("rounded-full bg-gradient-to-r from-brand-700");
      expect(s).toContain("GoogleAuthButton");
    }
  });
  it("hero chips and note removed",()=>{
    const page=read("src/app/(public)/page.tsx");
    expect(page).not.toContain("heroChipStrip");
    expect(page).not.toContain("heroNote");
  });
});
