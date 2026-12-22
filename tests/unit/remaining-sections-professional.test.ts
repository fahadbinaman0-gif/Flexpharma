import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
const read=(p:string)=>readFileSync(join(process.cwd(),p),"utf8");
describe("remaining sections professional (owner 2026-12-21)",()=>{
 it("phone rows, desktop tables hidden on phone",()=>{
  for(const p of ["src/app/(dashboard)/purchases/page.tsx","src/app/(dashboard)/customers/page.tsx","src/app/(dashboard)/suppliers/page.tsx","src/app/(dashboard)/expenses/page.tsx","src/components/sales/sales-live-search.tsx","src/app/(dashboard)/reports/sales/page.tsx","src/app/(dashboard)/reports/stock/page.tsx","src/app/(dashboard)/reports/expiry/page.tsx","src/app/(dashboard)/reports/suppliers/page.tsx"]){
   const s=read(p); expect(s).toContain("md:hidden"); expect(s).toMatch(/hidden[^"]*md:block/);
  }
 });
 it("stock take progress + dictionary empty states",()=>{
  expect(read("src/app/(dashboard)/stock-takes/page.tsx")).toContain("progressbar");
  expect(read("src/app/(dashboard)/purchases/new/page.tsx")).toContain("addSupplierFirst");
  expect(read("src/lib/i18n/dictionary.ts")).toContain("noSupplierPurchases");
 });
});
